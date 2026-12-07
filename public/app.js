const loginForm = document.forms.namedItem('login');
const groupForm = document.forms.namedItem('group');
const taskForm = document.forms.namedItem('task');
const tokenInput = loginForm.elements.namedItem('token');
const groupInput = groupForm.elements.namedItem('group');
const taskInput = taskForm.elements.namedItem('title');

const account = document.querySelector('body > header > div');
const sessionAction = account.querySelector('button');
const authorLabel = account.querySelector('span');

const panel = document.querySelector('.panel');
const workspace = taskForm.parentElement;
const list = workspace.querySelector('ul');
const summary = workspace.querySelector('p');
const notice = panel.querySelector('output');

let token = '';
let runId = 'manual';
let tasks = [];
let busy = false;

const request = async (path, { method = 'GET', body } = {}) =>
{
	const headers = { Authorization: `Bearer ${token}` };
	const options = { method, headers, cache: 'no-store' };

	if (body !== undefined)
	{
		headers['Content-Type'] = 'application/json';
		options.body = JSON.stringify(body);
	}

	const response = await fetch(`/api/${path}`, options);

	if (response.status === 204)
	{
		return;
	}

	const result = await response.json();

	if (!response.ok)
	{
		throw Object.assign(new Error(result.error), { status: response.status });
	}

	return result;
};

const report = (message, isError = false) =>
{
	notice.textContent = message;
	notice.classList.toggle('error', isError);
};

const showSession = (author) =>
{
	authorLabel.hidden = !author;
	authorLabel.textContent = author ? `${author.fullName} (${author.login})` : '';
	sessionAction.textContent = author ? 'Выйти' : 'Войти';
	loginForm.hidden = Boolean(author);
	groupForm.hidden = !author;
	workspace.hidden = !author;
};

const signOut = () =>
{
	token = '';
	runId = 'manual';
	tasks = [];
	groupInput.value = runId;
	taskForm.reset();
	loginForm.reset();
	render();
	showSession(null);
	tokenInput.focus();
};

const perform = async (action, control) =>
{
	if (busy)
	{
		return;
	}

	const restoreFocus = document.activeElement === control;
	busy = true;

	if (control)
	{
		control.disabled = true;
	}

	report('');

	try
	{
		await action();
	}
	catch (error)
	{
		if (error.status === 401 && loginForm.hidden)
		{
			signOut();
		}

		report(error.status ? error.message : 'Не удалось связаться с сервером. Попробуйте ещё раз.', true);
	}
	finally
	{
		busy = false;

		if (control)
		{
			control.disabled = false;
			if (restoreFocus && document.activeElement === document.body)
			{
				control.focus();
			}
		}
	}
};

const button = (label, type = 'button') =>
{
	const element = document.createElement('button');
	element.textContent = label;
	element.type = type;

	return element;
};

const refreshSummary = () =>
{
	const done = tasks.filter(task => task.done).length;

	summary.textContent = tasks.length
		? `Группа «${runId}». Выполнено ${done} из ${tasks.length}.`
		: `В группе «${runId}» пока нет дел.`;
};

const render = () =>
{
	list.replaceChildren(...tasks.map(taskRow));
	refreshSummary();
};

const loadGroup = async (group) =>
{
	tasks = await request(`tasks/?runId=${encodeURIComponent(group)}`);
	runId = group;
	render();
};

const taskRow = (task) =>
{
	const row = document.createElement('li');

	const label = document.createElement('label');

	const check = document.createElement('input');
	check.type = 'checkbox';
	check.checked = task.done;

	const title = document.createElement('span');

	const actions = document.createElement('div');

	const edit = button('Изменить');
	const remove = button('Удалить');
	const editTitle = document.createElement('span');
	const removeTitle = document.createElement('span');

	edit.append(editTitle);
	remove.append(removeTitle);

	const displayTitle = () =>
	{
		title.textContent = task.title;
		const actionTitle = ` дело «${task.title}»`;
		editTitle.textContent = actionTitle;
		removeTitle.textContent = actionTitle;
	};

	const path = `tasks/${task.id}/`;
	displayTitle();
	label.append(check, title);
	actions.append(edit, remove);
	row.append(label, actions);

	check.addEventListener('change', () =>
	{
		const done = check.checked;
		check.checked = task.done;

		perform(async () =>
		{
			const updated = await request(path, { method: 'PATCH', body: { done } });

			Object.assign(task, updated);
			check.checked = task.done;
			displayTitle();
			refreshSummary();
			report(task.done ? 'Дело отмечено выполненным.' : 'Отметка о выполнении снята.');
		});
	});

	edit.addEventListener('click', () =>
	{
		if (busy)
		{
			return;
		}

		const form = document.createElement('form');

		const input = document.createElement('input');
		input.value = task.title;
		input.required = true;

		const inputLabel = document.createElement('label');
		const inputTitle = document.createElement('span');
		inputTitle.textContent = 'Новое название дела';
		inputLabel.append(inputTitle, input);

		const save = button('Сохранить', 'submit');
		const cancel = button('Отмена');

		const closeEditor = () =>
		{
			form.remove();
			label.hidden = false;
			actions.hidden = false;
			edit.focus();
		};

		cancel.addEventListener('click', () =>
		{
			if (!busy)
			{
				closeEditor();
			}
		});

		form.addEventListener('submit', event =>
		{
			event.preventDefault();

			perform(async () =>
			{
				const updated = await request(path, { method: 'PATCH', body: { title: input.value } });

				Object.assign(task, updated);
				check.checked = task.done;
				displayTitle();
				refreshSummary();
				closeEditor();
				report('Название обновлено.');
			}, save);
		});

		label.hidden = true;
		actions.hidden = true;
		form.append(inputLabel, save, cancel);
		row.append(form);
		input.focus();
		input.select();
	});

	remove.addEventListener('click', () =>
	{
		perform(async () =>
		{
			await request(path, { method: 'DELETE' });

			tasks = tasks.filter(item => item.id !== task.id);
			const next = row.nextElementSibling?.querySelector('label:not([hidden]) input');

			row.remove();
			refreshSummary();
			(next ?? taskInput).focus();
			report('Дело удалено.');
		}, remove);
	});

	return row;
};

loginForm.addEventListener('submit', event =>
{
	event.preventDefault();

	perform(async () =>
	{
		token = tokenInput.value.trim();
		const author = await request('author/');

		loginForm.reset();
		showSession(author);
		taskInput.focus();
		await loadGroup(runId);
	}, event.submitter);
});

sessionAction.addEventListener('click', () =>
{
	if (busy)
	{
		return;
	}

	if (loginForm.hidden)
	{
		signOut();
		report('Сеанс завершён.');
		return;
	}

	tokenInput.focus();
});

groupForm.addEventListener('submit', event =>
{
	event.preventDefault();

	perform(async () =>
	{
		await loadGroup(groupInput.value);
		report('Список обновлён.');
	}, event.submitter);
});

taskForm.addEventListener('submit', event =>
{
	event.preventDefault();

	perform(async () =>
	{
		const task = await request('tasks/', { method: 'POST', body: { title: taskInput.value, runId } });

		tasks.push(task);
		list.append(taskRow(task));
		refreshSummary();
		taskForm.reset();
		taskInput.focus();
		report('Дело добавлено.');
	}, event.submitter);
});
