// Сгенерировано scripts/gen-api.mjs из OpenAPI бэкенда (pnpm gen:api). Не править вручную.

export interface paths {
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_api_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/system/restart": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Restart
         * @description Просит оболочку перезапустить бэкенд: нужно после обновления yt-dlp.
         */
        post: operations["restart_api_system_restart_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Settings */
        get: operations["get_settings_api_settings_get"];
        /** Put Settings */
        put: operations["put_settings_api_settings_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/onboarding/suggestions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Suggestions */
        get: operations["suggestions_api_onboarding_suggestions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/library/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Preview Templates
         * @description Живой пример шаблонов путей: считает music-tidy, как при настоящей организации.
         */
        post: operations["preview_templates_api_library_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/secrets/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Secrets Status */
        get: operations["get_secrets_status_api_secrets_status_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/secrets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Put Secrets */
        put: operations["put_secrets_api_secrets_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/secrets/env-candidate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Env Candidate */
        get: operations["env_candidate_api_secrets_env_candidate_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/secrets/import-env": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Post Import Env */
        post: operations["post_import_env_api_secrets_import_env_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/secrets/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Verify */
        post: operations["verify_api_secrets_verify_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/presets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Presets */
        get: operations["list_presets_api_presets_get"];
        put?: never;
        /** Create Preset */
        post: operations["create_preset_api_presets_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/presets/{preset_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete Preset */
        delete: operations["delete_preset_api_presets__preset_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/tools": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Tools */
        get: operations["list_tools_api_tools_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/tools/ytdlp/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Check Ytdlp */
        post: operations["check_ytdlp_api_tools_ytdlp_check_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/tools/ytdlp/update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Update Ytdlp */
        post: operations["update_ytdlp_api_tools_ytdlp_update_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/tools/{name}/install": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Install Tool */
        post: operations["install_tool_api_tools__name__install_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/probe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Probe */
        post: operations["probe_api_probe_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/probe/{probe_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Probe */
        get: operations["get_probe_api_probe__probe_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Search */
        post: operations["search_api_search_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/youtube/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Youtube Check */
        post: operations["youtube_check_api_youtube_check_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/preview/{probe_id}/{entry_id}/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Preview Audio */
        get: operations["preview_audio_api_preview__probe_id___entry_id__audio_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Jobs */
        get: operations["list_jobs_api_jobs_get"];
        put?: never;
        /** Create Job */
        post: operations["create_job_api_jobs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/jobs/clear-finished": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Clear Finished */
        post: operations["clear_finished_api_jobs_clear_finished_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/jobs/{job_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Job */
        get: operations["get_job_api_jobs__job_id__get"];
        put?: never;
        post?: never;
        /** Delete Job */
        delete: operations["delete_job_api_jobs__job_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/jobs/{job_id}/{action}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Job Action */
        post: operations["job_action_api_jobs__job_id___action__post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** History */
        get: operations["history_api_history_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/files/audio": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** File Audio */
        get: operations["file_audio_api_files_audio_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/covers/release/{release_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Release Cover
         * @description Миниатюра обложки кандидата-релиза: кэш, Cover Art Archive, запасные Deezer и iTunes.
         */
        get: operations["release_cover_api_covers_release__release_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/covers/file": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** File Cover */
        get: operations["file_cover_api_covers_file_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/decisions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Decisions */
        get: operations["decisions_api_organize_decisions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/decisions/{group_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Decision */
        get: operations["decision_api_organize_decisions__group_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/decisions/{group_id}/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve */
        post: operations["resolve_api_organize_decisions__group_id__resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/inbox": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Inbox */
        get: operations["inbox_api_organize_inbox_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/inbox/reidentify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Reidentify */
        post: operations["reidentify_api_organize_inbox_reidentify_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/inbox/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Accept */
        post: operations["accept_api_organize_inbox_accept_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/inbox/assign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Assign */
        post: operations["assign_api_organize_inbox_assign_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/inbox/trash": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Trash */
        post: operations["trash_api_organize_inbox_trash_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Runs */
        get: operations["list_runs_api_organize_runs_get"];
        put?: never;
        /** Start Run */
        post: operations["start_run_api_organize_runs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/runs/{run_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Run */
        get: operations["get_run_api_organize_runs__run_id__get"];
        put?: never;
        post?: never;
        /** Dispose Run */
        delete: operations["dispose_run_api_organize_runs__run_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/runs/{run_id}/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Resolve In Run */
        post: operations["resolve_in_run_api_organize_runs__run_id__resolve_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/runs/{run_id}/apply": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Apply Run */
        post: operations["apply_run_api_organize_runs__run_id__apply_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/runs/{run_id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Cancel Run */
        post: operations["cancel_run_api_organize_runs__run_id__cancel_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/journals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Journals */
        get: operations["journals_api_organize_journals_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/journals/{name}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Journal */
        get: operations["journal_api_organize_journals__name__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/journals/{name}/undo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Undo */
        post: operations["undo_api_organize_journals__name__undo_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/choices/clear": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Clear Choices */
        post: operations["clear_choices_api_organize_choices_clear_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Check */
        get: operations["check_api_organize_check_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/organize/predict": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Predict */
        post: operations["predict_api_organize_predict_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/collection": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Status */
        get: operations["status_api_collection_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/collection/rescan": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Rescan */
        post: operations["rescan_api_collection_rescan_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/collection/check": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Check
         * @description Треки превью, которые уже лежат в медиатеке: по исполнителю, альбому и названию.
         */
        post: operations["check_api_collection_check_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AcceptResult */
        AcceptResult: {
            /** Journal */
            journal?: string | null;
            /** Moved */
            moved: number;
            /** Errors */
            errors: string[];
        };
        /** AppearanceSettings */
        AppearanceSettings: {
            /**
             * Theme
             * @default system
             * @enum {string}
             */
            theme: "system" | "light" | "dark";
            /**
             * Accent
             * @default brand
             * @enum {string}
             */
            accent: "brand" | "system" | "sky" | "mint" | "lavender" | "peach" | "gold";
            /**
             * Sidebar Collapsed
             * @default false
             */
            sidebar_collapsed: boolean;
        };
        /** ApplyDTO */
        ApplyDTO: {
            /** Journal */
            journal?: string | null;
            /** Applied */
            applied?: string[];
            /** Missing */
            missing?: string[];
            /**
             * Files Moved
             * @default 0
             */
            files_moved: number;
            /**
             * Files Tagged
             * @default 0
             */
            files_tagged: number;
            /**
             * Covers Embedded
             * @default 0
             */
            covers_embedded: number;
            /**
             * Cancelled
             * @default false
             */
            cancelled: boolean;
        };
        /** AssignRequest */
        AssignRequest: {
            /** Paths */
            paths: string[];
            /** Release */
            release: string;
        };
        /** CandidateDTO */
        CandidateDTO: {
            /** Release Id */
            release_id: string;
            /** Title */
            title: string;
            /** Artist */
            artist: string;
            /** Date */
            date?: string | null;
            /** Year */
            year?: number | null;
            /** Original Year */
            original_year?: number | null;
            /** Country */
            country?: string | null;
            /** Status */
            status?: string | null;
            /** Albumtype */
            albumtype?: string | null;
            /** Label */
            label?: string | null;
            /** Catalognumber */
            catalognumber?: string | null;
            /**
             * Track Count
             * @default 0
             */
            track_count: number;
            /**
             * Disc Count
             * @default 1
             */
            disc_count: number;
            /**
             * Score
             * @default 0
             */
            score: number;
            /** Breakdown */
            breakdown?: {
                [key: string]: number;
            };
            /** Cover Url */
            cover_url?: string | null;
            /** Musicbrainz Url */
            musicbrainz_url?: string | null;
            /** Tracks */
            tracks?: components["schemas"]["TrackRefDTO"][];
            /** Mapping */
            mapping?: components["schemas"]["MappingDTO"][];
        };
        /** ChangeDTO */
        ChangeDTO: {
            /** Field */
            field: string;
            /** Old */
            old?: unknown;
            /** New */
            new?: unknown;
        };
        /** Chapter */
        Chapter: {
            /** Title */
            title: string;
            /** Start */
            start: number;
            /** End */
            end: number;
        };
        /** ChoiceRequest */
        ChoiceRequest: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "release" | "musicbrainz" | "skip" | "accept";
            /** Value */
            value?: string | null;
        };
        /** CollectionCheck */
        CollectionCheck: {
            status: components["schemas"]["CollectionStatus"];
            /** Duplicates */
            duplicates: components["schemas"]["DuplicateDTO"][];
        };
        /** CollectionCheckRequest */
        CollectionCheckRequest: {
            /** Probe Id */
            probe_id: string;
            /** Entry Ids */
            entry_ids?: string[];
            /**
             * Mode
             * @default tracks
             * @enum {string}
             */
            mode: "album" | "tracks";
            /** Overrides */
            overrides?: {
                [key: string]: components["schemas"]["TagGuess"];
            };
            album_override?: components["schemas"]["TagGuess"] | null;
        };
        /** CollectionStatus */
        CollectionStatus: {
            /** Root */
            root?: string | null;
            /**
             * State
             * @default off
             * @enum {string}
             */
            state: "off" | "scanning" | "ready" | "unavailable";
            /**
             * Tracks
             * @default 0
             */
            tracks: number;
            /** Scanned At */
            scanned_at?: string | null;
            /** Progress */
            progress?: number | null;
            /** Total */
            total?: number | null;
            /** Message */
            message?: string | null;
        };
        /** CreateJobRequest */
        CreateJobRequest: {
            /** Probe Id */
            probe_id: string;
            /** Entry Ids */
            entry_ids: string[];
            /**
             * Mode
             * @default tracks
             * @enum {string}
             */
            mode: "album" | "tracks";
            options?: components["schemas"]["DownloadOptions"];
            /** Overrides */
            overrides?: {
                [key: string]: components["schemas"]["TagGuess"];
            };
            album_override?: components["schemas"]["TagGuess"] | null;
            /** Keep Duplicates */
            keep_duplicates?: string[];
        };
        /** DecisionSummary */
        DecisionSummary: {
            /** Group Id */
            group_id: string;
            /** Job Id */
            job_id?: string | null;
            /** Title */
            title: string;
            /** Files */
            files: string[];
            /** Created At */
            created_at: string;
            /** Thumbnail */
            thumbnail?: string | null;
        };
        /**
         * DownloadOptions
         * @description Как качать: формат, качество, обработка. Сеть и cookies в общих настройках.
         */
        DownloadOptions: {
            /**
             * Format
             * @default original
             * @enum {string}
             */
            format: "original" | "mp3" | "m4a" | "opus" | "flac";
            /**
             * Mp3 Quality
             * @default 320
             * @enum {string}
             */
            mp3_quality: "320" | "v0";
            /**
             * Sponsorblock
             * @default true
             */
            sponsorblock: boolean;
            /**
             * Split Chapters
             * @default false
             */
            split_chapters: boolean;
        };
        /** DownloadSettings */
        DownloadSettings: {
            /**
             * Preset Id
             * @default original
             */
            preset_id: string;
            /**
             * Concurrency
             * @default 3
             */
            concurrency: number;
            /**
             * Sponsorblock
             * @default true
             */
            sponsorblock: boolean;
            /** Cookies Browser */
            cookies_browser?: ("firefox" | "chrome" | "edge" | "brave" | "opera" | "vivaldi" | "chromium") | null;
            /** Cookies File */
            cookies_file?: string | null;
            /** Proxy */
            proxy?: string | null;
            /** Rate Limit */
            rate_limit?: string | null;
        };
        /** DuplicateDTO */
        DuplicateDTO: {
            /** Entry Id */
            entry_id: string;
            /** Same Album */
            same_album: boolean;
            /** Path */
            path: string;
            /** Title */
            title?: string | null;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
        };
        /** Entry */
        Entry: {
            /** Id */
            id: string;
            /** Url */
            url: string;
            /** Extractor */
            extractor: string;
            /** Title */
            title: string;
            /** Duration */
            duration?: number | null;
            /** Thumbnail */
            thumbnail?: string | null;
            /** Cover Url */
            cover_url?: string | null;
            /** Uploader */
            uploader?: string | null;
            /** Index */
            index?: number | null;
            tags?: components["schemas"]["TagGuess"];
            /**
             * Already Downloaded
             * @default false
             */
            already_downloaded: boolean;
            /**
             * Available
             * @default true
             */
            available: boolean;
        };
        /** EnvCandidate */
        EnvCandidate: {
            /** Path */
            path?: string | null;
        };
        /** ErrorInfo */
        ErrorInfo: {
            /** Code */
            code: string;
            /** Message */
            message: string;
            /** Action */
            action?: string | null;
        };
        /** FileDTO */
        FileDTO: {
            /** Path */
            path: string;
            /** Name */
            name: string;
            /** Title */
            title?: string | null;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
            /** Tracknumber */
            tracknumber?: number | null;
            /**
             * Duration
             * @default 0
             */
            duration: number;
            /**
             * Has Art
             * @default false
             */
            has_art: boolean;
        };
        /** FormatInfo */
        FormatInfo: {
            /** Format Id */
            format_id: string;
            /** Ext */
            ext?: string | null;
            /** Acodec */
            acodec?: string | null;
            /** Abr */
            abr?: number | null;
            /** Asr */
            asr?: number | null;
            /** Filesize */
            filesize?: number | null;
            /** Protocol */
            protocol?: string | null;
        };
        /** GroupDTO */
        GroupDTO: {
            /** Group Id */
            group_id: string;
            /** Status */
            status: string;
            /** Reason */
            reason?: string | null;
            /** Title */
            title: string;
            /** Source Dir */
            source_dir: string;
            /** Files */
            files?: components["schemas"]["FileDTO"][];
            /** Alternatives */
            alternatives?: components["schemas"]["CandidateDTO"][];
            match?: components["schemas"]["CandidateDTO"] | null;
            plan?: components["schemas"]["PlanDTO"] | null;
            /**
             * Applicable
             * @default false
             */
            applicable: boolean;
            /**
             * Applied
             * @default false
             */
            applied: boolean;
            /** Job Id */
            job_id?: string | null;
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /** Health */
        Health: {
            /** Version */
            version: string;
            /** Pid */
            pid: number;
            ytdlp: components["schemas"]["RuntimeInfo"];
        };
        /** HistoryItem */
        HistoryItem: {
            /** Item Id */
            item_id: string;
            /** Job Id */
            job_id: string;
            /** Title */
            title?: string | null;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
            /** Source Url */
            source_url: string;
            /** Path */
            path?: string | null;
            /** Downloaded At */
            downloaded_at: string;
            /**
             * Exists
             * @default false
             */
            exists: boolean;
        };
        /** ImportEnvRequest */
        ImportEnvRequest: {
            /** Path */
            path?: string | null;
        };
        /** ImportEnvResult */
        ImportEnvResult: {
            /** Imported */
            imported: string[];
            /** Status */
            status: {
                [key: string]: boolean;
            };
        };
        /** InboxFileDTO */
        InboxFileDTO: {
            /** Path */
            path: string;
            /** Relative */
            relative: string;
            /** Name */
            name: string;
            /** Title */
            title?: string | null;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
            /**
             * Duration
             * @default 0
             */
            duration: number;
            /**
             * Size
             * @default 0
             */
            size: number;
            /**
             * Has Art
             * @default false
             */
            has_art: boolean;
            /** Modified */
            modified: string;
            /** Job Id */
            job_id?: string | null;
            /** Source Url */
            source_url?: string | null;
            /** Note */
            note?: string | null;
            /** Pending Decision */
            pending_decision?: string | null;
        };
        /** Job */
        Job: {
            /** Id */
            id: string;
            /** Created At */
            created_at: string;
            /** Updated At */
            updated_at: string;
            /** Source Url */
            source_url: string;
            /** Title */
            title: string;
            /** Subtitle */
            subtitle?: string | null;
            /** Thumbnail */
            thumbnail?: string | null;
            /**
             * Kind
             * @enum {string}
             */
            kind: "single" | "playlist";
            /**
             * Mode
             * @enum {string}
             */
            mode: "album" | "tracks";
            options: components["schemas"]["DownloadOptions"];
            album?: components["schemas"]["TagGuess"] | null;
            /** Folder */
            folder: string;
            /**
             * State
             * @enum {string}
             */
            state: "queued" | "running" | "paused" | "done" | "partial" | "failed" | "canceled";
            /** Organize State */
            organize_state?: ("pending" | "running" | "done" | "needs_decision" | "in_inbox" | "failed") | null;
            /** Organize Summary */
            organize_summary?: {
                [key: string]: unknown;
            } | null;
            /** Journal */
            journal?: string | null;
            /**
             * Hidden
             * @default false
             */
            hidden: boolean;
            /** Items */
            items?: components["schemas"]["JobItem"][];
            /** Progress */
            readonly progress: number;
            /** Counts */
            readonly counts: {
                [key: string]: number;
            };
        };
        /** JobItem */
        JobItem: {
            /** Id */
            id: string;
            /** Job Id */
            job_id: string;
            /** Idx */
            idx: number;
            /** Url */
            url: string;
            /** Extractor */
            extractor?: string | null;
            /** Video Id */
            video_id?: string | null;
            /** Title */
            title?: string | null;
            tags?: components["schemas"]["TagGuess"];
            /** Cover Url */
            cover_url?: string | null;
            /** Duration */
            duration?: number | null;
            /**
             * State
             * @enum {string}
             */
            state: "queued" | "downloading" | "processing" | "done" | "failed" | "canceled" | "paused";
            /** Stage */
            stage?: string | null;
            /**
             * Progress
             * @default 0
             */
            progress: number;
            /** Downloaded Bytes */
            downloaded_bytes?: number | null;
            /** Total Bytes */
            total_bytes?: number | null;
            /** Speed */
            speed?: number | null;
            /** Eta */
            eta?: number | null;
            /** File Path */
            file_path?: string | null;
            /** Final Path */
            final_path?: string | null;
            /** Organize Note */
            organize_note?: string | null;
            error?: components["schemas"]["ErrorInfo"] | null;
            /** Updated At */
            updated_at: string;
            /**
             * Keep Duplicate
             * @default false
             */
            keep_duplicate: boolean;
        };
        /** JournalDTO */
        JournalDTO: {
            /** Name */
            name: string;
            /** Created At */
            created_at: string;
            /** Source */
            source: string;
            /** Title */
            title?: string | null;
            /** Job Id */
            job_id?: string | null;
            /** Root */
            root?: string | null;
            /** Counts */
            counts?: {
                [key: string]: unknown;
            };
            /** Undone At */
            undone_at?: string | null;
        };
        /** JournalDetailDTO */
        JournalDetailDTO: {
            journal: components["schemas"]["JournalDTO"];
            /** Entries */
            entries: components["schemas"]["JournalEntryDTO"][];
            /**
             * Truncated
             * @default false
             */
            truncated: boolean;
        };
        /** JournalEntryDTO */
        JournalEntryDTO: {
            /** Op */
            op: string;
            /** Src */
            src?: string | null;
            /** Dst */
            dst?: string | null;
            /** Path */
            path?: string | null;
        };
        /** LibrarySettings */
        LibrarySettings: {
            /** Root */
            root?: string | null;
            /**
             * Inbox Name
             * @default _inbox
             */
            inbox_name: string;
            /** Collection */
            collection?: string | null;
            /**
             * Album Dir
             * @default {albumartist}/{album} ({year})
             */
            album_dir: string;
            /**
             * Compilation Dir
             * @default Various Artists/{album} ({year})
             */
            compilation_dir: string;
            /**
             * Track File
             * @default {track:02d} - {title}
             */
            track_file: string;
            /**
             * Multidisc File
             * @default {disc}-{track:02d} - {title}
             */
            multidisc_file: string;
            /**
             * Loose Dir
             * @default {albumartist}/Singles
             */
            loose_dir: string;
            /**
             * Loose File
             * @default {artist} - {title}
             */
            loose_file: string;
        };
        /** MappingDTO */
        MappingDTO: {
            /** File Index */
            file_index: number;
            /** Track Index */
            track_index: number;
            /** Duration Diff */
            duration_diff?: number | null;
        };
        /** OkResult */
        OkResult: {
            /** Ok */
            ok: boolean;
        };
        /** OrganizeSettings */
        OrganizeSettings: {
            /**
             * Auto Organize
             * @default true
             */
            auto_organize: boolean;
            /**
             * Auto Accept
             * @default 0.85
             */
            auto_accept: number;
            /**
             * Ask Below
             * @default 0.55
             */
            ask_below: number;
            /**
             * Embed Covers
             * @default true
             */
            embed_covers: boolean;
            /**
             * Save Cover File
             * @default true
             */
            save_cover_file: boolean;
            /**
             * Cover Art Archive
             * @default true
             */
            cover_art_archive: boolean;
            /**
             * Artist Image
             * @default true
             */
            artist_image: boolean;
            /**
             * Embed Artist Image
             * @default false
             */
            embed_artist_image: boolean;
            /**
             * Cover Min Size
             * @default 500
             */
            cover_min_size: number;
            /**
             * Cover Max Size
             * @default 1200
             */
            cover_max_size: number;
            /**
             * Use Lastfm
             * @default true
             */
            use_lastfm: boolean;
            /**
             * Use Fingerprint
             * @default true
             */
            use_fingerprint: boolean;
            /**
             * Contact Email
             * @default
             */
            contact_email: string;
        };
        /** PathsRequest */
        PathsRequest: {
            /** Paths */
            paths: string[];
        };
        /** PlanDTO */
        PlanDTO: {
            /** Cover Url */
            cover_url?: string | null;
            /** Cover Source */
            cover_source?: string | null;
            /** Target Dir */
            target_dir?: string | null;
            /** Tracks */
            tracks?: components["schemas"]["TrackPlanDTO"][];
            /**
             * Files Moved
             * @default 0
             */
            files_moved: number;
            /**
             * Tags Changed
             * @default 0
             */
            tags_changed: number;
        };
        /** PredictRequest */
        PredictRequest: {
            /** Probe Id */
            probe_id: string;
            /** Entry Ids */
            entry_ids?: string[];
            /**
             * Mode
             * @default tracks
             * @enum {string}
             */
            mode: "album" | "tracks";
            /**
             * Format
             * @default original
             * @enum {string}
             */
            format: "original" | "mp3" | "m4a" | "opus" | "flac";
            /** Overrides */
            overrides?: {
                [key: string]: components["schemas"]["TagGuess"];
            };
            album_override?: components["schemas"]["TagGuess"] | null;
        };
        /** PredictedTrackDTO */
        PredictedTrackDTO: {
            /** Entry Id */
            entry_id: string;
            /** Target Relative */
            target_relative: string;
            /** Title */
            title?: string | null;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
            /** Albumartist */
            albumartist?: string | null;
            /** Year */
            year?: number | null;
            /** Tracknumber */
            tracknumber?: number | null;
        };
        /** PredictionDTO */
        PredictionDTO: {
            /** Status */
            status: string;
            match?: components["schemas"]["CandidateDTO"] | null;
            /** Alternatives */
            alternatives?: components["schemas"]["CandidateDTO"][];
            /** Cover Url */
            cover_url?: string | null;
            /** Tracks */
            tracks?: components["schemas"]["PredictedTrackDTO"][];
        };
        /** Preset */
        Preset: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            options: components["schemas"]["DownloadOptions"];
            /**
             * Builtin
             * @default false
             */
            builtin: boolean;
        };
        /** PresetCreate */
        PresetCreate: {
            /** Name */
            name: string;
            options: components["schemas"]["DownloadOptions"];
        };
        /** ProbeRequest */
        ProbeRequest: {
            /** Url */
            url: string;
        };
        /** ProbeResult */
        ProbeResult: {
            /** Probe Id */
            probe_id: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "single" | "playlist";
            /** Source Url */
            source_url: string;
            /** Extractor */
            extractor: string;
            /** Title */
            title: string;
            /** Uploader */
            uploader?: string | null;
            /** Thumbnail */
            thumbnail?: string | null;
            /** Cover Url */
            cover_url?: string | null;
            /**
             * Is Album
             * @default false
             */
            is_album: boolean;
            album?: components["schemas"]["TagGuess"] | null;
            /** Entries */
            entries?: components["schemas"]["Entry"][];
            /** Formats */
            formats?: components["schemas"]["FormatInfo"][];
            /** Chapters */
            chapters?: components["schemas"]["Chapter"][];
            /** Duration Total */
            duration_total?: number | null;
            /** Playlist Url */
            playlist_url?: string | null;
        };
        /** ProblemDTO */
        ProblemDTO: {
            /** Code */
            code: string;
            /** Message */
            message: string;
            /**
             * Fatal
             * @default false
             */
            fatal: boolean;
        };
        /** QueuedResult */
        QueuedResult: {
            /** Queued */
            queued: boolean;
        };
        /** ReidentifyRequest */
        ReidentifyRequest: {
            /** Paths */
            paths: string[];
            /**
             * Mode
             * @default normal
             * @enum {string}
             */
            mode: "normal" | "fingerprint_only" | "rename_only";
        };
        /** RemovedResult */
        RemovedResult: {
            /** Removed */
            removed: number;
        };
        /** ResolveResultDTO */
        ResolveResultDTO: {
            group: components["schemas"]["GroupDTO"];
            /** Journal */
            journal?: string | null;
        };
        /** RunApplyRequest */
        RunApplyRequest: {
            /** Group Ids */
            group_ids: string[];
        };
        /** RunDTO */
        RunDTO: {
            /** Id */
            id: string;
            /** Root */
            root: string;
            /** Mode */
            mode: string;
            /** State */
            state: string;
            /** Error */
            error?: string | null;
            /** Created At */
            created_at: string;
            /** Stage */
            stage?: string | null;
            /**
             * Current
             * @default 0
             */
            current: number;
            /** Total */
            total?: number | null;
            /** Problems */
            problems?: components["schemas"]["ProblemDTO"][];
            /** Summary */
            summary?: {
                [key: string]: number;
            };
            /** Groups */
            groups?: components["schemas"]["GroupDTO"][];
            /** Unreadable */
            unreadable?: string[];
            /** Journals */
            journals?: string[];
        };
        /** RunRequest */
        RunRequest: {
            /** Root */
            root: string;
            /**
             * Mode
             * @default normal
             * @enum {string}
             */
            mode: "normal" | "fingerprint_only" | "rename_only";
            /**
             * Covers
             * @default true
             */
            covers: boolean;
            /** Lastfm */
            lastfm?: boolean | null;
            /** Fingerprint */
            fingerprint?: boolean | null;
        };
        /** RunResolveRequest */
        RunResolveRequest: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "release" | "musicbrainz" | "skip" | "accept";
            /** Value */
            value?: string | null;
            /** Group Id */
            group_id: string;
        };
        /** RuntimeInfo */
        RuntimeInfo: {
            /** Version */
            version?: string | null;
            /** Ejs Version */
            ejs_version?: string | null;
            /** Channel */
            channel: string;
            /** Installed */
            installed?: string | null;
            /**
             * Pending Restart
             * @default false
             */
            pending_restart: boolean;
            /** Last Check */
            last_check?: string | null;
        };
        /** SearchItem */
        SearchItem: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "song" | "album" | "video" | "playlist";
            /** Url */
            url: string;
            /** Title */
            title: string;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
            /** Year */
            year?: number | null;
            /** Duration */
            duration?: number | null;
            /** Thumbnail */
            thumbnail?: string | null;
            /**
             * Source
             * @enum {string}
             */
            source: "ytmusic_songs" | "ytmusic_albums" | "youtube" | "soundcloud";
        };
        /** SearchRequest */
        SearchRequest: {
            /** Query */
            query: string;
            /**
             * Source
             * @default ytmusic_songs
             * @enum {string}
             */
            source: "ytmusic_songs" | "ytmusic_albums" | "youtube" | "soundcloud";
        };
        /** SearchResult */
        SearchResult: {
            /** Query */
            query: string;
            /**
             * Source
             * @enum {string}
             */
            source: "ytmusic_songs" | "ytmusic_albums" | "youtube" | "soundcloud";
            /** Items */
            items: components["schemas"]["SearchItem"][];
        };
        /** Settings */
        Settings: {
            /**
             * Onboarded
             * @default false
             */
            onboarded: boolean;
            library?: components["schemas"]["LibrarySettings"];
            download?: components["schemas"]["DownloadSettings"];
            organize?: components["schemas"]["OrganizeSettings"];
            tools?: components["schemas"]["ToolsSettings"];
            appearance?: components["schemas"]["AppearanceSettings"];
        };
        /** StartedResult */
        StartedResult: {
            /** Started */
            started: boolean;
        };
        /** Suggestions */
        Suggestions: {
            /** Library Root */
            library_root: string;
            /** Env File */
            env_file?: string | null;
            /** Contact Email */
            contact_email?: string | null;
        };
        /**
         * TagGuess
         * @description Теги, которые будут записаны в файл.
         */
        TagGuess: {
            /** Title */
            title?: string | null;
            /** Artist */
            artist?: string | null;
            /** Album */
            album?: string | null;
            /** Albumartist */
            albumartist?: string | null;
            /** Year */
            year?: number | null;
            /** Tracknumber */
            tracknumber?: number | null;
            /** Tracktotal */
            tracktotal?: number | null;
            /** Discnumber */
            discnumber?: number | null;
        };
        /** TemplateExample */
        TemplateExample: {
            /**
             * Kind
             * @enum {string}
             */
            kind: "album" | "multidisc" | "compilation" | "loose";
            /** Path */
            path?: string | null;
        };
        /** TemplatePreview */
        TemplatePreview: {
            /** Examples */
            examples: components["schemas"]["TemplateExample"][];
            /** Problems */
            problems: components["schemas"]["TemplateProblem"][];
        };
        /** TemplateProblem */
        TemplateProblem: {
            /** Template */
            template: string;
            /**
             * Level
             * @enum {string}
             */
            level: "error" | "warning";
            /** Message */
            message: string;
        };
        /** TemplateSet */
        TemplateSet: {
            /** Album Dir */
            album_dir: string;
            /** Compilation Dir */
            compilation_dir: string;
            /** Track File */
            track_file: string;
            /** Multidisc File */
            multidisc_file: string;
            /** Loose Dir */
            loose_dir: string;
            /** Loose File */
            loose_file: string;
        };
        /** ToolStatusDTO */
        ToolStatusDTO: {
            /** Name */
            name: string;
            /** Found */
            found: boolean;
            /** Path */
            path?: string | null;
            /** Version */
            version?: string | null;
            /** Source */
            source?: string | null;
            /** Detail */
            detail?: string | null;
            /**
             * Installable
             * @default true
             */
            installable: boolean;
        };
        /** ToolsDTO */
        ToolsDTO: {
            /** Tools */
            tools: components["schemas"]["ToolStatusDTO"][];
            /** Installing */
            installing: string[];
            ytdlp: components["schemas"]["RuntimeInfo"];
        };
        /** ToolsSettings */
        ToolsSettings: {
            /** Ffmpeg Path */
            ffmpeg_path?: string | null;
            /** Js Runtime */
            js_runtime?: ("deno" | "node" | "bun" | "quickjs") | null;
            /** Js Runtime Path */
            js_runtime_path?: string | null;
            /** Fpcalc Path */
            fpcalc_path?: string | null;
            /**
             * Ytdlp Channel
             * @default stable
             * @enum {string}
             */
            ytdlp_channel: "stable" | "nightly";
            /** Ytdlp Last Check */
            ytdlp_last_check?: string | null;
        };
        /** TrackPlanDTO */
        TrackPlanDTO: {
            /** Source */
            source: string;
            /** Target */
            target: string;
            /** Target Relative */
            target_relative: string;
            /** Moves */
            moves: boolean;
            /** Changes */
            changes?: components["schemas"]["ChangeDTO"][];
            /**
             * New Art
             * @default false
             */
            new_art: boolean;
        };
        /** TrackRefDTO */
        TrackRefDTO: {
            /** Position */
            position: number;
            /** Disc */
            disc: number;
            /** Title */
            title: string;
            /** Length */
            length?: number | null;
            /** Artist */
            artist?: string | null;
        };
        /** TrashedResult */
        TrashedResult: {
            /** Trashed */
            trashed: number;
        };
        /** UndoRequest */
        UndoRequest: {
            /**
             * Dry Run
             * @default false
             */
            dry_run: boolean;
        };
        /** UndoResult */
        UndoResult: {
            /**
             * Moves
             * @default 0
             */
            moves: number;
            /**
             * Tags
             * @default 0
             */
            tags: number;
            /**
             * Covers
             * @default 0
             */
            covers: number;
            /**
             * Dirs
             * @default 0
             */
            dirs: number;
            /**
             * Errors
             * @default 0
             */
            errors: number;
        };
        /** UpdateCheck */
        UpdateCheck: {
            /** Current */
            current?: string | null;
            /** Latest */
            latest?: string | null;
            /** Available */
            available: boolean;
            /** Channel */
            channel: string;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
        /** VerifyResult */
        VerifyResult: {
            /**
             * Lastfm
             * @enum {string}
             */
            lastfm: "ok" | "invalid" | "missing" | "error";
            /**
             * Acoustid
             * @enum {string}
             */
            acoustid: "ok" | "invalid" | "missing" | "error";
        };
        /** YoutubeCheck */
        YoutubeCheck: {
            /** Ok */
            ok: boolean;
            error?: components["schemas"]["ErrorInfo"] | null;
            /** Url */
            url?: string | null;
            /** Title */
            title?: string | null;
        };
        /** DecisionsEvent */
        DecisionsEvent: {
            /** Count */
            count: number;
        };
        /**
         * Empty
         * @description Сигнал без данных: перечитать список.
         */
        Empty: Record<string, never>;
        /** HelloEvent */
        HelloEvent: {
            /** Version */
            version: string;
        };
        /**
         * JobProgressEvent
         * @description Частый прогресс трека, прореженный шиной.
         */
        JobProgressEvent: {
            /** Id */
            id: string;
            /** Job Id */
            job_id: string;
            /**
             * State
             * @constant
             */
            state: "downloading";
            /** Progress */
            progress: number;
            /** Downloaded Bytes */
            downloaded_bytes: number;
            /**
             * Total Bytes
             * @default null
             */
            total_bytes: number | null;
            /**
             * Speed
             * @default null
             */
            speed: number | null;
            /**
             * Eta
             * @default null
             */
            eta: number | null;
        };
        /** JobRemovedEvent */
        JobRemovedEvent: {
            /** Id */
            id: string;
        };
        /** NoticeEvent */
        NoticeEvent: {
            /**
             * Level
             * @enum {string}
             */
            level: "info" | "warning" | "error";
            /** Message */
            message: string;
            /**
             * Kind
             * @default null
             */
            kind: string | null;
            /**
             * Job Id
             * @default null
             */
            job_id: string | null;
        };
        /** OrganizerEvent */
        OrganizerEvent: {
            /** Busy */
            busy: boolean;
            /**
             * Task
             * @default null
             */
            task: string | null;
            /** Queued */
            queued: number;
        };
        /** OrganizerProgressEvent */
        OrganizerProgressEvent: {
            /** Task */
            task: string;
            /**
             * Stage
             * @default null
             */
            stage: string | null;
            /**
             * Current
             * @default 0
             */
            current: number;
            /**
             * Total
             * @default null
             */
            total: number | null;
            /**
             * Message
             * @default
             */
            message: string;
        };
        /** RunGroupEvent */
        RunGroupEvent: {
            /** Run Id */
            run_id: string;
            group: components["schemas"]["GroupDTO"];
        };
        /** RunProgressEvent */
        RunProgressEvent: {
            /** Run Id */
            run_id: string;
            /**
             * Stage
             * @default null
             */
            stage: string | null;
            /**
             * Current
             * @default 0
             */
            current: number;
            /**
             * Total
             * @default null
             */
            total: number | null;
            /**
             * Message
             * @default
             */
            message: string;
        };
        /**
         * SecretsEvent
         * @description Какие ключи API заданы.
         */
        SecretsEvent: {
            [key: string]: boolean;
        };
        /** ToolInstallEvent */
        ToolInstallEvent: {
            /** Name */
            name: string;
            /**
             * State
             * @enum {string}
             */
            state: "started" | "downloading" | "done" | "error";
            /**
             * Done
             * @default null
             */
            done: number | null;
            /**
             * Total
             * @default null
             */
            total: number | null;
            /** @default null */
            status: components["schemas"]["ToolStatusDTO"] | null;
            /**
             * Message
             * @default null
             */
            message: string | null;
        };
        /** YtdlpUpdateEvent */
        YtdlpUpdateEvent: {
            /**
             * State
             * @enum {string}
             */
            state: "started" | "done" | "error";
            /**
             * Message
             * @default null
             */
            message: string | null;
            /**
             * Versions
             * @default null
             */
            versions: {
                [key: string]: string;
            } | null;
            /**
             * Restart Required
             * @default null
             */
            restart_required: boolean | null;
        };
        /** EventPayloads */
        EventPayloads: {
            hello: components["schemas"]["HelloEvent"];
            settings: components["schemas"]["Settings"];
            secrets: components["schemas"]["SecretsEvent"];
            job: components["schemas"]["Job"];
            job_item: components["schemas"]["JobItem"];
            job_progress: components["schemas"]["JobProgressEvent"];
            job_removed: components["schemas"]["JobRemovedEvent"];
            tool_install: components["schemas"]["ToolInstallEvent"];
            ytdlp_update: components["schemas"]["YtdlpUpdateEvent"];
            organizer: components["schemas"]["OrganizerEvent"];
            organizer_progress: components["schemas"]["OrganizerProgressEvent"];
            notice: components["schemas"]["NoticeEvent"];
            decisions: components["schemas"]["DecisionsEvent"];
            inbox: components["schemas"]["Empty"];
            journals: components["schemas"]["Empty"];
            run: components["schemas"]["RunDTO"];
            run_group: components["schemas"]["RunGroupEvent"];
            run_progress: components["schemas"]["RunProgressEvent"];
            collection: components["schemas"]["CollectionStatus"];
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    health_api_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
        };
    };
    restart_api_system_restart_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResult"];
                };
            };
        };
    };
    get_settings_api_settings_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Settings"];
                };
            };
        };
    };
    put_settings_api_settings_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: unknown;
                };
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Settings"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    suggestions_api_onboarding_suggestions_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Suggestions"];
                };
            };
        };
    };
    preview_templates_api_library_preview_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TemplateSet"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TemplatePreview"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_secrets_status_api_secrets_status_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: boolean;
                    };
                };
            };
        };
    };
    put_secrets_api_secrets_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    [key: string]: string | null;
                };
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: boolean;
                    };
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    env_candidate_api_secrets_env_candidate_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EnvCandidate"];
                };
            };
        };
    };
    post_import_env_api_secrets_import_env_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ImportEnvRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ImportEnvResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    verify_api_secrets_verify_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VerifyResult"];
                };
            };
        };
    };
    list_presets_api_presets_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Preset"][];
                };
            };
        };
    };
    create_preset_api_presets_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PresetCreate"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Preset"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_preset_api_presets__preset_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                preset_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_tools_api_tools_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ToolsDTO"];
                };
            };
        };
    };
    check_ytdlp_api_tools_ytdlp_check_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpdateCheck"];
                };
            };
        };
    };
    update_ytdlp_api_tools_ytdlp_update_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StartedResult"];
                };
            };
        };
    };
    install_tool_api_tools__name__install_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                name: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StartedResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    probe_api_probe_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ProbeRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProbeResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_probe_api_probe__probe_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                probe_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProbeResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    search_api_search_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SearchRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SearchResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    youtube_check_api_youtube_check_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["YoutubeCheck"];
                };
            };
        };
    };
    preview_audio_api_preview__probe_id___entry_id__audio_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                probe_id: string;
                entry_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_jobs_api_jobs_get: {
        parameters: {
            query?: {
                active?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_job_api_jobs_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateJobRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    clear_finished_api_jobs_clear_finished_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RemovedResult"];
                };
            };
        };
    };
    get_job_api_jobs__job_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                job_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    delete_job_api_jobs__job_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                job_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    job_action_api_jobs__job_id___action__post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                job_id: string;
                action: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    history_api_history_get: {
        parameters: {
            query?: {
                q?: string;
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HistoryItem"][];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    file_audio_api_files_audio_get: {
        parameters: {
            query: {
                path: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    release_cover_api_covers_release__release_id__get: {
        parameters: {
            query?: {
                artist?: string;
                album?: string;
            };
            header?: never;
            path: {
                release_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    file_cover_api_covers_file_get: {
        parameters: {
            query: {
                path: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    decisions_api_organize_decisions_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DecisionSummary"][];
                };
            };
        };
    };
    decision_api_organize_decisions__group_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_api_organize_decisions__group_id__resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                group_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChoiceRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResolveResultDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    inbox_api_organize_inbox_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InboxFileDTO"][];
                };
            };
        };
    };
    reidentify_api_organize_inbox_reidentify_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReidentifyRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["QueuedResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    accept_api_organize_inbox_accept_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PathsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AcceptResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    assign_api_organize_inbox_assign_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AssignRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AcceptResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    trash_api_organize_inbox_trash_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PathsRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TrashedResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_runs_api_organize_runs_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RunDTO"][];
                };
            };
        };
    };
    start_run_api_organize_runs_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RunRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RunDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_run_api_organize_runs__run_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RunDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    dispose_run_api_organize_runs__run_id__delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    resolve_in_run_api_organize_runs__run_id__resolve_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RunResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GroupDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    apply_run_api_organize_runs__run_id__apply_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RunApplyRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ApplyDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    cancel_run_api_organize_runs__run_id__cancel_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                run_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RunDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    journals_api_organize_journals_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JournalDTO"][];
                };
            };
        };
    };
    journal_api_organize_journals__name__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                name: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["JournalDetailDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    undo_api_organize_journals__name__undo_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                name: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UndoRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UndoResult"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    clear_choices_api_organize_choices_clear_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RemovedResult"];
                };
            };
        };
    };
    check_api_organize_check_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProblemDTO"][];
                };
            };
        };
    };
    predict_api_organize_predict_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PredictRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PredictionDTO"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    status_api_collection_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CollectionStatus"];
                };
            };
        };
    };
    rescan_api_collection_rescan_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CollectionStatus"];
                };
            };
        };
    };
    check_api_collection_check_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CollectionCheckRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CollectionCheck"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
