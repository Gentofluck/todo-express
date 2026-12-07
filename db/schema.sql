BEGIN;

CREATE TABLE IF NOT EXISTS public.tasks
(
	id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	owner_login text NOT NULL,
	title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
	done boolean NOT NULL DEFAULT false,
	run_id text NOT NULL CHECK (run_id ~ '^[A-Za-z0-9_-]{1,64}$'),
	created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tasks_owner_run_created_idx
	ON public.tasks (owner_login, run_id, created_at, id);

COMMIT;
