# Architecture details

Read this before changing encryption, sync, relays, cloud stores or the Firebase rules. PLAN.md §8–§11 has the reasoning. This file describes what the code actually does.

## Contents
1. Encryption (`app/src/features/crypto/`)
2. Sync engine (`app/src/features/sync/engine.ts`)
3. Live relays (`app/src/features/sync/live/`)
4. Cloud stores (`app/src/features/sync/cloud/`)
5. Firebase security rules (`firebase/database.rules.json`)
6. The Phase 0 spike (`app/src/features/spike/`)

---

## 1. Encryption

**Building blocks:**
- WebCrypto AES-256-GCM.
- Argon2id from `hash-wasm`.
- HKDF-SHA256.
- `fflate` deflate.
- Byte type: `Bytes = Uint8Array<ArrayBuffer>` (`bytes.ts`). Use `toBytes()` to convert. With TypeScript 7, WebCrypto needs `ArrayBuffer`-backed arrays.

**Vault (`vault.ts`).** A random **master key** is created once. It is stored only in wrapped (encrypted) form, in a `Manifest`:

```
{ format, v: 1, kdf, recoverySalt, byPassphrase, byRecovery, keyId, createdAt }
```

- `byPassphrase`: the master key, AES-GCM-wrapped with a key from Argon2id(passphrase). Uses `DEFAULT_KDF` = 64 MiB, 3 iterations.
- `byRecovery`: the master key wrapped with a key derived from the **recovery key**:
  - 160 random bits, Crockford base32, shown as 8 groups of 4.
  - `parseRecoveryKey` accepts O→0 and I/L→1, and ignores case and spaces.
- The wrap AAD is `pn/wrap/v1/{purpose}`.
- API:
  - `createVault(passphrase, kdf?)` → `{ master, manifest, recoveryKey }`;
  - `unlockWithPassphrase`, `unlockWithRecoveryKey`, `changePassphrase` (keeps the master key);
  - `WrongSecretError` on a bad secret.
- The manifest is stored as UTF-8 JSON in the cloud file named `manifest`. That's safe because it holds only wrapped keys, salts and KDF settings.

**Keyring (`envelope.ts`).** `Keyring.fromMaster(master, keyId)` derives the data key with HKDF, info `pn/data/v1/{keyId}`. The `keyId` allows key rotation later: every envelope records the key id it was sealed with.

**Sealed envelope v1.** Used for every cloud file and every live message:

```
offset size field
0      2    magic "PN"
2      1    version = 1
3      1    flags (bit 0 = deflate-compressed before encryption)
4      4    keyId (uint32, big-endian)
8      12   AES-GCM nonce (random per seal)
20     …    ciphertext + 16-byte tag
```

- The AAD (authenticated data) is `header (20 bytes) ‖ "kind\0docId\0deviceId"` (`SealContext`).
- So a file renamed to another doc or device, or a live message replayed into another doc, fails to open with `TamperedDataError`. This is deliberate and covered by a test.
- `kind` values in use:
  - `'live'` (a live-channel frame);
  - `'pg'` (page copy);
  - `'ws'` (workspace or notebook-tree copy).
- New data types get a new `kind`.

## 2. Sync engine: `DocSync`

Constructor options:

```
{ doc, docId, kind, deviceId, keyring, cloud, relay?, liveDelayMs=50, saveDelayMs=30000, pollMs=10000, onStatus?, onError?, onSealed? }
```

The flow:
- **Local update** (origin ≠ `REMOTE_ORIGIN`):
  1. Mark `dirty`.
  2. Queue the update; `flushLive()` runs after `liveDelayMs` and merges the batch with `Y.mergeUpdates`.
  3. Schedule `save()` after `saveDelayMs`.
- **`flushLive()`:**
  1. Frame as `[1][float64 sentAt][update]`.
  2. `seal` with `kind: 'live'`.
  3. `relay.publish(docId, {deviceId, payload})`.
- **Live receive:**
  1. Skip the device's own messages.
  2. `open`, then unframe.
  3. `Y.applyUpdate(doc, update, REMOTE_ORIGIN)`.
  4. Record `lastLatencyMs` = now − sentAt.
- **`save()`:**
  - If dirty, it clears `dirty` first, then seals `Y.encodeStateAsUpdate(doc)` and writes `<kind>.<docId>.<deviceId>`.
  - On failure it sets `dirty = true` again, so the next save retries.
  - It records the written version, so the device's own file isn't re-merged.
- **`pull()`:**
  1. Lists `<kind>.<docId>.*`.
  2. For each file whose `version` differs from the last merged one, it reads and opens it. The context's deviceId comes from the file name.
  3. Applies the update with `REMOTE_ORIGIN`.
- **Start and stop:**
  - `start()` runs `pull()` first, then subscribes to the relay after `lastLiveId`, then polls Drive whenever the relay is offline or absent.
  - `stop()` flushes, saves, unsubscribes and waits for `idle()`.
- **`syncNow()`** = flushLive + save + pull. It backs the "Sync now" button.
- **Status:** `SyncStatus = { live: 'on'|'off'|'none', dirty, lastSavedAt?, lastRemoteAt?, lastLatencyMs?, errors }`.

Behaviours the tests lock in (`tests/sync.test.ts`):
- live delivery;
- no ping-pong (receiving never uploads);
- offline edits on both devices merge with nothing lost;
- concurrent move and text edit on the same canvas item;
- the Drive fallback when the live channel is down;
- each device writes only its own file, and those files are unreadable;
- a fresh install restores everything;
- a failed upload stays dirty and the retry succeeds.

Any change to the engine must keep all of these passing.

## 3. Live relays

The interface (`live/types.ts`):

```ts
interface LiveMessage { id: string; deviceId: string; payload: Uint8Array }
interface LiveRelay {
  publish(docId, { deviceId, payload }): Promise<void>;
  subscribe(docId, cb, afterId?): () => void;   // ordered delivery, resumes after afterId
  isOnline(): boolean;
  onStatus(cb: (online: boolean) => void): () => void;
}
```

- **`FirebaseRelay(db, uid)`:**
  - Pushes `{ d: deviceId, c: base64(payload), t: serverTimestamp() }` to `live/{uid}/{docId}`.
  - Subscribes with `orderByKey()` + `startAfter(afterId)`; push keys are time-ordered.
  - Online status comes from `.info/connected`.
  - `prune(docId)` removes messages older than 7 days.
  - Call `dispose()` when done.
- **`BroadcastRelay(namespace = 'pn-live')`:** a `BroadcastChannel` between tabs of the same browser, used by the local demo. It has `setOnline()` to simulate going offline.
- **`MemoryRelayHub` / `MemoryRelay`:** in-memory, for tests. The hub keeps history; `createClient()` makes one device's relay; `setOnline(false)` queues sends in an outbox.

## 4. Cloud stores

The interface (`cloud/types.ts`):

```ts
interface CloudFile { id: string; name: string; version: string }
interface CloudStore {
  list(prefix: string): Promise<CloudFile[]>;
  read(f: CloudFile): Promise<Uint8Array>;
  write(name: string, data: Uint8Array): Promise<CloudFile>;  // create or replace by name
  remove(f: CloudFile): Promise<void>;
}
```

- **`GoogleDriveStore(getToken)`:**
  - Uses the REST API with `spaces=appDataFolder`.
  - Creates files with a multipart upload and updates them with `PATCH …?uploadType=media`.
  - `version` is Drive's own file `version`.
  - Retries 429 and 5xx errors with exponential backoff (up to 4 retries); other errors throw `DriveError`.
  - Needs only the `https://www.googleapis.com/auth/drive.appdata` scope, which is non-sensitive (no Google review needed).
- **`LocalStorageCloud(ns = 'pn-cloud')`:** the local demo.
- **`MemoryCloud`:** for tests. Set `failing = true` to simulate an outage; `writes` counts uploads (used by the no-ping-pong test).

## 5. Firebase security rules

The file is `firebase/database.rules.json`; tests are in `app/tests/rules/rules.test.ts`.

**`users/$uid`:**
- `publicKey` can be read by any signed-in user and written only by the owner.
- `devices` is private to the owner.

**`live/$uid`:**
- Only the owner can read or write it. It has `.indexOn: ["t"]`.
- Each message must have exactly `d`, `c` and `t`.
- `c` must be a string of at most 350,000 characters.
- `t` must be no later than now + 60 s.

**`rooms/$roomId`** (sharing, PLAN.md §11.4):
- Room members can read it.
- `members/$uid`:
  - the owner can change it;
  - a creator can make themselves owner while the room is empty;
  - an invitee can join with exactly the role from their invite;
  - a non-owner can remove themselves.
- `keys/$uid/$ver`: written by the owner, or by an invitee copying their own invite's `wrappedKey` and `keyVersion`.
- Editors and the owner can write `snapshot`, `updates`, `attachments` and `comments`:
  - updates are append-or-delete only, and `u` must equal `auth.uid`;
  - an attachment's chunk ids must match `/^[0-9]$/`, which keeps attachments to about 5 MB.
- `presence/$uid`: only that member can write it.

**`invites/$emailKey/$roomId`:**
- The email key is `auth.token.email.toLowerCase().replace('.', ',')`.
  - Database keys can't contain `.`. Rules' `replace` swaps every match.
  - Tests build the key with the `emailKey()` helper.
- Only the user with that **verified** email can read the invite.
- The room owner writes it; the invitee can delete it.
- It requires `role`, `from` (= auth.uid), `fromKey`, `wrappedKey` and `keyVersion` (a string).

**Running the tests:**
- Emulator tests run through `firebase emulators:exec … --project demo-personal-notes`.
- A `demo-` project id never touches a real Firebase project.
- `tests/rules/firebaseRelay.test.ts` runs the real `FirebaseRelay` + `DocSync` against the emulator. It asserts laptop→phone delivery in under 1 s, and that the database holds no plaintext.

## 6. The Phase 0 spike

`session.ts` / `SpikePage.tsx`. The real app's screens will replace it in Phase 1, but it shows the full pipeline.

- **Local demo:**
  - Runs under `navigator.locks.request('pn-demo-vault')`, so two tabs don't both create a vault.
  - Uses a manifest in `LocalStorageCloud` and a `BroadcastRelay`.
- **Google:**
  - `signInWithPopup` with the `drive.appdata` scope.
  - The Google access token is kept for Drive; Firebase auth is used for the relay.
  - The flow: create or unlock the vault from the `manifest` file in Drive, then `FirebaseRelay` plus `prune`.
  - The doc id is `SPIKE_DOC_ID = 'spike-page'`.
- **Editor:**
  - TipTap with `StarterKit.configure({ undoRedo: false })`, because Yjs owns the history.
  - `Collaboration.configure({ document: doc, field: 'body' })`.
- **Firebase config:** `src/lib/firebase.ts` reads `VITE_FIREBASE_*` from `app/.env.local`, and `hasFirebaseConfig` hides the Google option when they're missing.
