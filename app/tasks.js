'use strict';

let tripTasks = [];
let tasksAccount;
let tasksRequest;
let tasksLoaded = false;
let tasksError = '';
const taskLinkPattern = /^task=([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
let linkedTask = location.hash.slice(1).match(taskLinkPattern)?.[1] ?? null;
let focusLinkedTask = Boolean(linkedTask);
const completingTasks = new Map();
let assigneeDirectory;
let assigneeRequest;

function canManageTasks(access = membership) {
  return access?.role === 'owner' || access?.task_access === true;
}

function taskAccount() {
  const account = cloud.user();
  return account && membership ? `${account}/${membership.family_id}/${membership.role}/${canManageTasks()}` : null;
}

function resetTasks() {
  tripTasks = [];
  tasksAccount = null;
  tasksRequest = null;
  tasksLoaded = false;
  tasksError = '';
  completingTasks.clear();
  assigneeDirectory = null;
  assigneeRequest = null;
}

function knownFamilyPeople() {
  return assigneeDirectory?.account === taskAccount() ? assigneeDirectory?.people ?? [] : [];
}

function familyPersonName(person) {
  return person?.display_name || person?.email || 'Family member';
}

function familyPeople(refresh = false) {
  const account = taskAccount();
  if (!account || !canManageTasks()) return Promise.resolve([]);
  if (assigneeRequest?.account === account) return assigneeRequest.promise;
  if (!refresh && assigneeDirectory?.account === account && Date.now() - assigneeDirectory.fetchedAt < 30000) {
    return Promise.resolve(assigneeDirectory.people);
  }
  const promise = cloud.familyPeople().then(people => {
    if (account === taskAccount()) {
      const changed = JSON.stringify(knownFamilyPeople()) !== JSON.stringify(people);
      assigneeDirectory = { account, people, fetchedAt: Date.now() };
      if (changed) {
        refreshTaskView();
        renderFamilyPeople();
      }
    }
    return people;
  }).finally(() => {
    if (assigneeRequest?.promise === promise) assigneeRequest = null;
  });
  assigneeRequest = { account, promise };
  return promise;
}

function assigneeLabel(user) {
  if (user === cloud.user()) return 'Assigned to you';
  const person = knownFamilyPeople().find(person => person.user_id === user);
  return person ? `Assigned to ${familyPersonName(person)}` : 'Assigned to family';
}

function checklistAssigneeName(user, number) {
  if (user === cloud.user()) return 'You';
  const person = knownFamilyPeople().find(person => person.user_id === user);
  return person ? familyPersonName(person) : `Family member ${number}`;
}

function checklistTaskItem(trip, item) {
  return tripTasks.find(task => task.id === item.id && task.trip_id === trip.id && task.assigned_to === item.assignedTo);
}

function todoDone(item, task) {
  return task ? taskDone(task) : Boolean(item.packed);
}

function taskDone(task) {
  return completingTasks.get(task.id) ?? task.completed;
}

function refreshChecklistTaskRows() {
  const trip = currentTrip();
  if (!trip) return;
  for (const name of app.querySelectorAll('[data-todo-person]')) {
    const number = name.previousElementSibling.textContent;
    name.textContent = checklistAssigneeName(name.dataset.todoPerson, number);
  }
  for (const field of app.querySelectorAll('[data-checklist-task]')) {
    const item = trip.items.find(entry => entry.id === field.dataset.checklistTask);
    if (!item?.assignedTo) continue;
    const task = checklistTaskItem(trip, item);
    const checked = todoDone(item, task);
    if (checked !== Boolean(field.closest('.todo-done'))) {
      render(document.activeElement?.id);
      return;
    }
    field.checked = checked;
    field.disabled = !task || task.assigned_to !== cloud.user() || completingTasks.has(task.id);
    const row = field.closest('.item');
    row.classList.toggle('checked', field.checked);
    const description = row.querySelector('[data-assignee-label]');
    description.textContent = `Assigned to ${checklistAssigneeName(item.assignedTo, description.dataset.assigneeLabel)}`;
  }
}

function todoAssignmentField() {
  if (currentTrip()?.guestAccess) return '';
  if (!canManageTasks()) return '';
  return `<div class="todo-assignment" data-todo-assignment hidden>
    <label for="todo-assignee">Assign to</label>
    <select name="assignedTo" id="todo-assignee" disabled><option value="">Unassigned</option></select>
    <small class="muted" data-assignee-status role="status"></small></div>`;
}

function showTodoAssignment(container, visible) {
  const field = container.querySelector('[data-todo-assignment]');
  if (!field) return;
  field.hidden = !visible;
  const select = field.querySelector('select');
  select.disabled = !visible || field.dataset.loaded !== 'ready';
  if (!visible || field.dataset.loaded) return;
  const account = taskAccount();
  const status = field.querySelector('[data-assignee-status]');
  field.dataset.loaded = 'loading';
  status.textContent = 'Loading family members…';
  familyPeople(true).then(family => {
    if (!field.isConnected || account !== taskAccount()) return;
    const people = family.filter(person => person.user_id !== cloud.user() && currentTrip()?.travellers?.includes(person.user_id));
    for (const person of people) select.add(new Option(familyPersonName(person), person.user_id));
    field.dataset.loaded = people.length ? 'ready' : 'empty';
    select.disabled = field.hidden || !people.length;
    status.textContent = people.length ? '' : 'Ask the organiser to add someone under Edit trip first.';
  }).catch(() => {
    if (!field.isConnected || account !== taskAccount()) return;
    delete field.dataset.loaded;
    status.textContent = 'Connect to the internet to choose a family member.';
  });
}

function syncTasks() {
  const account = taskAccount();
  if (account !== tasksAccount) {
    resetTasks();
    tasksAccount = account;
  }
  if (!account || tasksRequest || completingTasks.size) return tasksRequest;
  const request = cloud.tasks(membership.family_id).then(rows => {
    if (tasksRequest !== request || account !== taskAccount()) return;
    const previousIds = new Set(tripTasks.map(task => task.id));
    if (tasksLoaded && rows.some(task => task.assigned_to === cloud.user() && !task.completed && !previousIds.has(task.id))) {
      notify('You have a new trip task. Open Tasks to see it.');
    }
    const changed = !tasksLoaded || tasksError || JSON.stringify(rows) !== JSON.stringify(tripTasks);
    tripTasks = rows;
    tasksLoaded = true;
    tasksError = '';
    if (changed) refreshTaskView();
    if (canManageTasks() && (changed || page === 'family' || page === 'tasks')) {
      familyPeople().catch(() => {});
    }
  }).catch(() => {
    if (tasksRequest !== request || account !== taskAccount() || tasksError) return;
    tasksError = 'Couldn’t refresh your tasks. We’ll try again when you’re connected.';
    refreshTaskView();
  }).finally(() => {
    if (tasksRequest === request) tasksRequest = null;
  });
  tasksRequest = request;
  return request;
}

function taskCount() {
  return tripTasks.filter(task => task.trip_id===data.active && task.assigned_to === cloud.user() && !taskDone(task)).length;
}

function refreshTaskView() {
  refreshChecklistTaskRows();
  const badge = document.querySelector('#task-badge');
  const count = taskCount();
  if (badge) {
    badge.hidden = !count;
    badge.textContent = count;
    badge.parentElement.ariaLabel = count ? `To-do, ${count} open tasks` : 'To-do';
  }
  const list = document.querySelector('#trip-task-list');
  if (list) {
    const focus = list.contains(document.activeElement) ? document.activeElement.id : '';
    list.innerHTML = taskList();
    if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
    showLinkedTask();
  }
}

function showLinkedTask() {
  if (page !== 'tasks' || editor.open || !focusLinkedTask || !tasksLoaded || !linkedTask) return;
  const target = tripTasks.find(task => task.id === linkedTask);
  if (target && target.trip_id !== data.active && data.trips.some(trip => trip.id === target.trip_id)) {
    data.active = target.trip_id;
    mode = 'out';
    render();
    return;
  }
  const row = document.getElementById('linked-task-' + linkedTask);
  if (row) {
    focusLinkedTask = false;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
  }
}

function openTaskFromNotification(hash) {
  const task = hash.match(taskLinkPattern)?.[1]?.toLowerCase();
  if (!task && hash !== 'tasks') return;
  linkedTask = task ?? null;
  focusLinkedTask = Boolean(task);
  if (!inviteCode && !activation) history.replaceState(null, '', '#' + hash);
  page = cloud.user() ? 'tasks' : 'family';
  render();
  if (page === 'tasks') syncTasks();
}

function taskList() {
  if (!accountReady) return '<p class="muted">Loading your family…</p>';
  if (!membership) return '<p>Sign in and join a family to share trip tasks.</p><button class="button" data-page="family">Open Family</button>';
  const user = cloud.user();
  const grouped = new Map([[user, []]]);
  if (canManageTasks()) {
    for (const person of knownFamilyPeople()) if (person.user_id !== user) grouped.set(person.user_id, []);
  }
  for (const task of tripTasks) {
    if (task.trip_id !== data.active || (task.assigned_to !== user && !canManageTasks())) continue;
    if (!grouped.has(task.assigned_to)) grouped.set(task.assigned_to, []);
    grouped.get(task.assigned_to).push(task);
  }
  const heading = (label, rows, editable) => `<section class="task-group"><h2>${escapeHtml(label)}</h2>
    ${rows.length ? `<ul>${rows.map(task => taskRow(task, editable)).join('')}</ul>` : '<p class="muted">No tasks here yet.</p>'}</section>`;
  const unavailable = linkedTask && tasksLoaded && !tripTasks.some(task => task.id === linkedTask);
  return `${tasksError ? `<p role="status">${tasksError}</p>` : ''}
    ${unavailable ? '<p role="status">This task is no longer available to this account.</p>' : ''}
    ${tasksLoaded ? [...grouped].map(([personId, rows]) => {
      const person = knownFamilyPeople().find(person => person.user_id === personId);
      return heading(personId === user ? 'Your tasks' : `Tasks for ${familyPersonName(person)}`, rows, personId === user);
    }).join('') :
      tasksError ? '' : '<p class="muted">Loading your tasks…</p>'}`;
}

function taskRow(task, editable) {
  const trip = data.trips.find(entry => entry.id === task.trip_id);
  const details = [trip?.name || 'Trip', task.due_on && `Due ${formatDate(task.due_on)}`].filter(Boolean).join(' · ');
  const title = `<span><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(details)}</small></span>`;
  return `<li class="task-row" ${linkedTask === task.id ? `id="linked-task-${task.id}" tabindex="-1"` : ''}>${editable
    ? `<label class="check"><input id="task-${task.id}" data-task-complete="${task.id}" type="checkbox" ${taskDone(task) ? 'checked' : ''} ${completingTasks.has(task.id) ? 'disabled' : ''}>${title}</label>`
    : `${title}<span class="task-state ${task.completed ? 'done' : ''}">${task.completed ? 'Done' : 'To do'}</span>`}</li>`;
}

function tasksPage() {
  return `<section class="card task-card"><div class="task-header"><h1>Trip tasks</h1>
    ${canManageTasks() ? '<button class="button primary" data-action="assign-tasks">Assign tasks</button>' : ''}
    </div>${window.LittleLuggagePush?.controls() ?? ''}<div id="trip-task-list">${taskList()}</div></section>`;
}

async function assignTasksForm(button) {
  const account = taskAccount();
  if (!canManageTasks()) return;
  button.disabled = true;
  try {
    const partners = (await familyPeople(true)).filter(person => person.user_id !== cloud.user() && currentTrip()?.travellers?.includes(person.user_id));
    if (!button.isConnected || account !== taskAccount() || editor.open) return;
    if (!partners.length) {
      notify('Add a traveller under Edit trip before assigning a task.');
      return;
    }
    const trips = data.trips.filter(trip => trip.id===data.active && !trip.sample);
    if (!trips.length) {
      notify('Create a trip first, then assign your tasks.');
      return;
    }
    const selected = trips.find(trip => trip.id === data.active) ?? trips[0];
    const options = entries => entries.map(([value, label]) =>
        `<option value="${escapeHtml(value)}" ${value === selected.id ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('');
    let batch;
    let signature;
    const form = openForm('Assign trip tasks', `
      <label>Trip<select name="trip">${options(trips.map(trip => [trip.id, trip.name]))}</select></label>
      <label>Assign to<select name="partner">${options(partners.map(partner => [partner.user_id, familyPersonName(partner)]))}</select></label>
      <label>Due date<input type="date" name="due" value="${escapeHtml(selected.departure)}"></label>
      <label>Tasks <small class="muted">Enter one task per line.</small>
        <textarea name="titles" rows="4" maxlength="4000" placeholder="Fill up the car&#10;Check the car seat" required></textarea></label>
      <p class="task-form-message" role="status" hidden></p>`, async (values, form) => {
      const submit = form.querySelector('[type="submit"]');
      const fields = Array.from(form.elements);
      const status = form.querySelector('.task-form-message');
      const titles = [...new Set(values.get('titles').split(/\r?\n/).map(title => title.trim()).filter(Boolean))];
      const showError = message => {
        status.textContent = message;
        status.hidden = false;
      };
      if (!titles.length || titles.length > 25 || titles.some(title => Array.from(title).length > 160)) {
        showError('Enter 1–25 tasks, up to 160 characters each.');
        return;
      }
      const common = { family_id: membership?.family_id, trip_id: values.get('trip'),
        assigned_to: values.get('partner'), due_on: values.get('due') || null };
      const nextSignature = JSON.stringify([common, titles]);
      if (signature !== nextSignature) {
        batch = titles.map(title => ({ ...common, id: id(), title }));
        signature = nextSignature;
      }
      fields.forEach(field => { field.disabled = true; });
      submit.textContent = 'Assigning…';
      status.hidden = true;
      try {
        await syncShared();
        if (account !== taskAccount()) throw new Error('Sign in again to assign tasks.');
        if (pending[common.trip_id] && !baseline.has(common.trip_id)) throw new Error('Wait for this trip to sync, then try again.');
        await cloud.assignTasks(batch);
        if (account !== taskAccount()) return;
        if (editor.contains(form) && editor.open) editor.close();
        notify(titles.length === 1 ? '1 task assigned.' : `${titles.length} tasks assigned.`);
        await tasksRequest;
        await syncTasks();
      } catch (error) {
        showError(error.message);
      } finally {
        fields.forEach(field => { field.disabled = false; });
        submit.textContent = 'Assign tasks';
      }
    }, { label: 'Assign tasks' });
    form.elements.trip.onchange = () => {
      form.elements.due.value = trips.find(trip => trip.id === form.elements.trip.value).departure;
    };
  } catch (error) {
    if (account === taskAccount()) notify(error.message);
  } finally {
    button.disabled = false;
  }
}

async function completeTripTask(input) {
  const account = taskAccount();
  const taskId = input.dataset.taskComplete;
  const completed = input.checked;
  const task = tripTasks.find(task => task.id === taskId && task.assigned_to === cloud.user());
  if (!account || !task || completingTasks.has(taskId)) return;
  completingTasks.set(taskId, completed);
  input.disabled = true;
  try {
    await tasksRequest;
    if (account !== taskAccount()) return;
    const updated = await cloud.setTaskComplete(taskId, completed);
    if (account === taskAccount()) tripTasks = tripTasks.map(row => row.id === taskId ? updated : row);
  } catch (error) {
    if (account === taskAccount()) notify(error.message);
  } finally {
    if (account === taskAccount()) {
      completingTasks.delete(taskId);
      refreshTaskView();
      if (document.activeElement === document.body) focusControl(input.id);
    }
  }
}
