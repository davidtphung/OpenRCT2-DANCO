// Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
/**
 * Public surface of the platform layer: environment, key-value storage, passwordless email auth,
 * the save system (local store, migrations, cloud stores, sync), player profiles, feature-flagged
 * transactional email and the Fixed-Scenario leaderboard. The UI imports from here only. Importing
 * this module has no side effects and touches no browser global; everything is created through the
 * factory functions below. See docs/AUTH_AND_SAVES.md for the flows and for what is untested.
 */

// env
export { readEnv } from './env';
export type { PlatformEnv } from './env';

// storage abstraction
export { browserStore, memoryStore } from './kv';
export type { KeyValueStore } from './kv';

// auth
export { AuthError, createAuth } from './auth';
export type { AuthAdapter, AuthErrorCode, AuthUser, CodeRequestResult, CreateAuthOptions } from './auth';

// saves
export { CURRENT_SCHEMA_VERSION, SAVE_FILE_FORMAT, SaveError } from './saves/schema';
export type { SaveEnvelope, SaveErrorCode, SaveMeta, SaveSummary } from './saves/schema';
export { migrateEnvelope, registerMigration } from './saves/migrations';
export type { Migration } from './saves/migrations';
export { createIndexedDbStore } from './saves/localStore';
export type { AtomicLocalSaveStore, LocalSaveStore } from './saves/localStore';
export { createDevCloudStore } from './saves/cloudStore';
export type { CloudSaveStore } from './saves/cloudStore';
export { createSupabaseCloudStore } from './saves/supabaseCloudStore';
export { createSaveManager } from './saves/saveManager';
export type { SaveInput, SaveManager, SaveManagerOptions } from './saves/saveManager';

// sync
export { createSyncEngine } from './saves/sync';
export type { SyncConflict, SyncEngine, SyncResult } from './saves/sync';

// profile
export { createProfileStore } from './profile';
export type { PlayerProfile, ProfileStore, ProfileStoreOptions } from './profile';

// email (feature-flagged)
export { createEmailService, renderEmail } from './email';
export type { EmailKind, EmailSendResult, EmailService, EmailServiceOptions, RenderedEmail } from './email';

// leaderboard
export { LeaderboardError, createLeaderboard } from './leaderboard';
export type { Leaderboard, LeaderboardEntry, LeaderboardErrorCode, LeaderboardOptions, LeaderboardSubmission } from './leaderboard';
