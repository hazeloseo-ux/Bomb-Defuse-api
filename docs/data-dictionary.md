# Data dictionary

Generated from the database by `npm run docs:dictionary` on 2026-12-04, then described by hand.

### `answers`

One player's answer to one question; a player can answer each question only once.

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `answer_id` | integer | no | auto number | ; PK | Unique id of the answer. |
| `player_id` | integer | no |  | ; FK REFERENCES players(player_id) ON DELETE CASCADE; UNIQUE (uq_one_answer) | The player who answered; the answer is deleted with the player. |
| `question_id` | integer | no |  | ; FK REFERENCES questions(question_id) ON DELETE RESTRICT; UNIQUE (uq_one_answer) | The question that was answered; a question that has answers cannot be deleted. |
| `choice_index` | smallint | no |  | ; CHECK (ck_answers_choice_index_range) | The choice the player picked, as an index from the four choices. |
| `correct` | boolean | no |  |  | Whether the chosen choice matched the correct index of the question. |
| `points` | integer | no | `0` | ; CHECK (ck_answers_points_not_negative) | Points awarded for this answer; never negative. |
| `answered_at` | timestamp with time zone | no | `now()` |  | When the answer was submitted. |

### `defuse_steps`

The ordered steps a player must finish to defuse their bomb.

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `step_id` | integer | no | auto number | ; PK | Unique id of the step. |
| `player_id` | integer | no |  | ; FK REFERENCES players(player_id) ON DELETE CASCADE; UNIQUE (uq_player_step_number) | The player this step belongs to; deleted with the player. |
| `step_number` | smallint | no |  | ; UNIQUE (uq_player_step_number); CHECK (ck_defuse_steps_number_range) | Position of the step in the player's sequence; unique per player. |
| `description` | character varying(255) | no |  |  | What the player must do in this step. |
| `completed` | boolean | no | `false` |  | Whether the step is done. |
| `completed_at` | timestamp with time zone | yes |  |  | When the step was completed; empty until then. |

### `game_sessions`

One game run by a host with a chosen question set, joined by a six-digit code.

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `session_id` | integer | no | auto number | ; PK | Unique id of the session. |
| `host_id` | integer | no |  | ; FK REFERENCES users(user_id) ON DELETE RESTRICT | The user who hosts the session. |
| `question_set_id` | integer | no |  | ; FK REFERENCES question_sets(question_set_id) ON DELETE RESTRICT | The question set played in this session. |
| `join_code` | character varying(6) | no |  | ; UNIQUE (game_sessions_join_code_key); CHECK (ck_game_sessions_join_code_six_digits) | Six-digit code players use to join; unique. |
| `status` | character varying(20) | no | `'WAITING'` | ; CHECK (ck_game_sessions_status_valid) | Stage of the session; a new session starts as WAITING. |
| `time_limit_seconds` | integer | no | `300` | ; CHECK (ck_game_sessions_time_limit_positive) | Time limit of the game in seconds; 300 by default. |
| `started_at` | timestamp with time zone | yes |  |  | When the host started the game; empty before that. |
| `ended_at` | timestamp with time zone | yes |  |  | When the game ended; empty while it is running. |
| `created_at` | timestamp with time zone | no | `now()` |  | When the session was created. |
| `current_position` | integer | yes |  |  | Number of the question being played, starting at 1 when the game starts; the host can only move to the next number. |
| `question_started_at` | timestamp with time zone | yes |  |  | When the current question was shown, set by the server and used to measure how long a player took to answer. |

### `players`

A user's seat in one session, with the score and bomb progress.

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `player_id` | integer | no | auto number | ; PK | Unique id of the player seat. |
| `session_id` | integer | no |  | ; FK REFERENCES game_sessions(session_id) ON DELETE CASCADE; UNIQUE (uq_one_seat); UNIQUE (uq_player_nickname) | The session that was joined; deleted with the session. |
| `user_id` | integer | no |  | ; FK REFERENCES users(user_id) ON DELETE RESTRICT; UNIQUE (uq_one_seat) | The user who joined; one seat per user in a session. |
| `nickname` | character varying(50) | no |  | ; UNIQUE (uq_player_nickname) | Display name in the session; unique within it. |
| `score` | integer | no | `0` | ; CHECK (ck_players_score_not_negative) | Total points so far; never negative. |
| `defuse_progress` | integer | no | `0` | ; CHECK (ck_players_defuse_progress_range) | How many defusing steps the player has completed, within the allowed range. |
| `mistakes` | integer | no | `0` | ; CHECK (ck_players_mistakes_range) | Number of mistakes made so far, within the allowed range. |
| `joined_at` | timestamp with time zone | no | `now()` |  | When the player joined. |

### `question_sets`

A host's named collection of questions (a quiz).

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `question_set_id` | integer | no | auto number | ; PK | Unique id of the set. |
| `host_id` | integer | no |  | ; FK REFERENCES users(user_id) ON DELETE RESTRICT | The user who owns the set. |
| `title` | character varying(100) | no |  |  | Name of the set. |
| `description` | text | yes |  |  | Optional longer explanation of the set. |
| `created_at` | timestamp with time zone | no | `now()` |  | When the set was created. |
| `cover_filename` | character varying(255) | yes |  |  | Optional file name of the cover image of the set. |

### `questions`

One multiple-choice question that belongs to a question set.

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `question_id` | integer | no | auto number | ; PK | Unique id of the question. |
| `question_set_id` | integer | no |  | ; FK REFERENCES question_sets(question_set_id) ON DELETE CASCADE | The set the question belongs to; deleted with the set. |
| `question_type` | character varying(10) | no |  | ; CHECK (ck_questions_type_valid) | Kind of question; only the allowed values are accepted. |
| `question_text` | text | no |  |  | The question as shown to players. |
| `choice_a` | character varying(255) | no |  |  | Answer choice A. |
| `choice_b` | character varying(255) | no |  |  | Answer choice B. |
| `choice_c` | character varying(255) | no |  |  | Answer choice C. |
| `choice_d` | character varying(255) | no |  |  | Answer choice D. |
| `correct_index` | smallint | no |  | ; CHECK (ck_questions_correct_index_range) | Index of the correct choice, within the allowed range. |

### `users`

A person who can log in to the system, with a role.

| Column | Type | Null | Default | Keys and rules | Description |
|---|---|---|---|---|---|
| `user_id` | integer | no | auto number | ; PK | Unique id of the user. |
| `school_id` | character varying(20) | no |  | ; UNIQUE (users_school_id_key) | School identification number; unique. |
| `username` | character varying(50) | no |  | ; UNIQUE (users_username_key) | Login name; unique. |
| `email` | character varying(255) | yes |  | UNIQUE (users_email_key) | Optional email address; unique when given. |
| `password_hash` | character varying(255) | no |  |  | Hashed password; the plain password is never stored. |
| `role` | character varying(20) | no | `'PLAYER'` | ; CHECK (ck_users_role_valid) | What the user may do in the system; PLAYER by default. |
| `created_at` | timestamp with time zone | no | `now()` |  | When the account was created. |
| `full_name` | character varying(100) | no |  |  | The real name of the user. |

