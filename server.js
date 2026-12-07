import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import pg from 'pg';

const login = process.env.MOODLE_LOGIN?.trim();
const fullName = process.env.MOODLE_FULL_NAME?.trim();
const token = process.env.API_TOKEN?.trim();
const connectionString = process.env.DATABASE_URL?.trim();
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);


const app = express();
const api = express.Router({ strict: true });
const database = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
const author = { login, fullName };
const fields = 'id, owner_login AS "ownerLogin", title, done, run_id AS "runId", created_at AS "createdAt"';
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

app.enable('strict routing');
app.disable('x-powered-by');

database.on('error', error => console.error('PostgreSQL:', error.code ?? error.message));

const hash = (value) =>
{
	return createHash('sha256').update(value).digest();
};

const fail = (response, status, message) =>
{
	return response.status(status).json({ error: message });
};

const validRunId = (value) =>
{
	return typeof value === 'string' && value.length >= 1 && value.length <= 64 && !/[^A-Za-z0-9_-]/.test(value);
};

const cleanTitle = (value) =>
{
	if (typeof value !== 'string')
	{
		return null;
	}

	const title = value.trim();
	const length = [...title].length;

	return length >= 1 && length <= 200 && !title.includes('\0') ? title : null;
};

const allowedFields = (body, allowed) =>
{
	if (!body || typeof body !== 'object' || Array.isArray(body))
	{
		return false;
	}

	const keys = Object.keys(body);

	return keys.length > 0 && keys.every(key => allowed.includes(key));
};

const query = async (sql, values) =>
{
	try
	{
		return await database.query(sql, values);
	}
	catch (error)
	{
		console.error('PostgreSQL:', error.code ?? error.message);
		throw Object.assign(new Error('База данных недоступна.'), { status: 503 });
	}
};

const sendTask = (response, row) =>
{
	if (!row)
	{
		return fail(response, 404, 'Дело не найдено.');
	}

	return response.json(row);
};

const expectedToken = hash(token);

app.get('/login/', (_request, response) => response.type('text/plain').send(login));

api.use((request, response, next) =>
{
	response.set('Cache-Control', 'no-store');

	const match = /^Bearer ([^\s]+)$/i.exec(request.get('authorization') ?? '');

	if (!match || !timingSafeEqual(hash(match[1]), expectedToken))
	{
		response.set('WWW-Authenticate', 'Bearer');
		return fail(response, 401, 'Требуется действующий токен.');
	}

	next();
});

api.use(express.json({ limit: '16kb' }));
api.get('/author/', (_request, response) => response.json(author));

api.get('/tasks/', async (request, response) =>
{
	const { runId } = request.query;

	if (!validRunId(runId))
	{
		return fail(response, 400, 'Укажите корректный runId.');
	}

	const { rows } = await query(
		`SELECT ${fields} FROM public.tasks WHERE owner_login = $1 AND run_id = $2 ORDER BY created_at, id`,
		[login, runId]
	);

	response.json(rows);
});

api.post('/tasks/', async (request, response) =>
{
	const body = request.body;

	if (!allowedFields(body, ['title', 'runId']))
	{
		return fail(response, 400, 'Передайте только title и runId.');
	}

	const title = cleanTitle(body.title);

	if (title === null || !validRunId(body.runId))
	{
		return fail(response, 400, 'Проверьте название дела и runId.');
	}

	const { rows } = await query(
		`INSERT INTO public.tasks (id, owner_login, title, done, run_id, created_at)
		VALUES ($1, $2, $3, false, $4, now()) RETURNING ${fields}`,
		[randomUUID(), login, title, body.runId]
	);

	response.status(201).json(rows[0]);
});

api.param('id', (_request, response, next, id) =>
{
	if (id.length !== 36 || !uuidPattern.test(id))
	{
		return fail(response, 400, 'Некорректный UUID.');
	}

	next();
});

api.get('/tasks/:id/', async (request, response) =>
{
	const { rows } = await query(
		`SELECT ${fields} FROM public.tasks WHERE id = $1 AND owner_login = $2`,
		[request.params.id, login]
	);

	sendTask(response, rows[0]);
});

api.patch('/tasks/:id/', async (request, response) =>
{
	const body = request.body;

	if (!allowedFields(body, ['title', 'done']))
	{
		return fail(response, 400, 'Передайте title, done или оба поля.');
	}

	const hasTitle = Object.hasOwn(body, 'title');
	const hasDone = Object.hasOwn(body, 'done');
	const title = hasTitle ? cleanTitle(body.title) : null;

	if ((hasTitle && title === null) || (hasDone && typeof body.done !== 'boolean'))
	{
		return fail(response, 400, 'Проверьте название дела и отметку о выполнении.');
	}

	const { rows } = await query(
		`UPDATE public.tasks SET title = COALESCE($3, title), done = COALESCE($4, done)
		WHERE id = $1 AND owner_login = $2 RETURNING ${fields}`,
		[request.params.id, login, title, hasDone ? body.done : null]
	);

	sendTask(response, rows[0]);
});

api.delete('/tasks/:id/', async (request, response) =>
{
	const { rowCount } = await query(
		'DELETE FROM public.tasks WHERE id = $1 AND owner_login = $2',
		[request.params.id, login]
	);

	if (rowCount === 0)
	{
		return fail(response, 404, 'Дело не найдено.');
	}

	response.status(204).end();
});

api.use((_request, response) => fail(response, 404, 'Маршрут не найден.'));
api.use((error, _request, response, next) =>
{
	if (response.headersSent)
	{
		return next(error);
	}

	if (error.status === 503)
	{
		return fail(response, 503, error.message);
	}

	if (error.status >= 400 && error.status < 500)
	{
		return fail(response, 400, 'Некорректный запрос или JSON.');
	}

	console.error(error);
	return fail(response, 500, 'Внутренняя ошибка сервера.');
});

app.use('/api', api);
app.use(express.static(fileURLToPath(new URL('./public/', import.meta.url))));

app.listen(port, host, () => console.log(`Listening on ${host}:${port}`));
