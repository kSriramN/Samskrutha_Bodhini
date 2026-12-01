import {normalize, createId} from './domain.js';
import {calendarDate, localDay, progress} from './tasks.js';

export function setupTasks({db, refresh, toast, errorText, isReady}) {
  const $ = id => document.getElementById(id);
  const dateLabel = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year: 'numeric'});
  let observedToday = localDay();
  let day = observedToday;
  let period = 'week';
  let records = [];
  let editing = null;
  let busy = false;
  $('taskDay').value = day;

  function button(label, handler, className = 'text-btn') {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = className;
    action.textContent = label;
    action.onclick = handler;
    return action;
  }

  function cell(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function selectDay(value) {
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || !$('taskDay').validity.valid) value = day;
    day = value;
    $('taskDay').value = value;
    render(records);
  }

  function edit(task = null) {
    if (busy || !isReady()) return;
    editing = task;
    $('taskEditorTitle').textContent = task ? 'Edit task' : 'New task';
    $('taskTitle').value = task?.title ?? '';
    $('editTaskDay').max = task?.completed ? localDay() : '';
    $('editTaskDay').value = task?.day ?? day;
    $('taskError').textContent = '';
    $('taskEditor').showModal();
  }

  async function change(operation, onError = toast, onSaved = () => {}) {
    if (busy) return;
    busy = true;
    $('saveTask').disabled = true;
    try {
      await operation();
      onSaved();
      await refresh();
    } catch (error) {
      onError(errorText(error));
      render(records);
    } finally {
      $('saveTask').disabled = false;
      busy = false;
    }
  }

  function render(tasks) {
    records = tasks;
    const today = localDay();
    if (day === observedToday && today !== observedToday) {
      day = today;
      $('taskDay').value = today;
    }
    observedToday = today;
    const summary = progress(tasks, day, period, today);
    const daily = summary.days.find(row => row.day === day);
    const visible = tasks.filter(task => task.day === day).sort((a,b) => a.title.localeCompare(b.title));
    $('streak').textContent = `${summary.streak}-day streak · Best ${summary.longest} · ${summary.lifetimePoints} lifetime XP`;
    $('daySummary').textContent = `${daily.completed} of ${visible.length} completed · ${daily.points} points`;
    $('noTasks').hidden = visible.length > 0;
    $('taskList').replaceChildren(...visible.map(task => {
      const row = document.createElement('li');
      row.className = 'task-row';
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.dataset.taskId = task.id;
      checkbox.checked = task.completed;
      checkbox.disabled = task.day > today;
      checkbox.onchange = async () => {
        const requested = checkbox.checked;
        checkbox.checked = task.completed;
        await change(() => db.setTaskCompleted(task.id, requested));
        for (const input of $('taskList').querySelectorAll('input')) {
          if (input.dataset.taskId === task.id) input.focus();
        }
      };
      const title = cell('span', task.title);
      title.dir = 'auto';
      label.append(checkbox, title);
      const actions = document.createElement('div');
      const editButton = button('Edit', () => edit(task));
      const deleteButton = button('Delete', () => {
        const impact = task.completed ? ' Its points and completion will be removed.' : '';
        if (confirm(`Delete “${task.title}”?${impact}`)) change(() => db.removeTask(task.id));
      }, 'danger');
      editButton.setAttribute('aria-label', `Edit ${task.title}`);
      deleteButton.setAttribute('aria-label', `Delete ${task.title}`);
      actions.append(editButton, deleteButton);
      row.append(label, actions);
      return row;
    }));
    $('periodSummary').textContent = `${summary.completed} completed · ${summary.points} points`;
    const first = calendarDate(summary.days[0].day);
    const last = calendarDate(summary.days.at(-1).day);
    $('periodDates').textContent = dateLabel.formatRange?.(first, last) ?? [first, last].map(date => dateLabel.format(date)).join(' – ');
    $('progressDays').replaceChildren(...summary.days.map(row => {
      const tr = document.createElement('tr');
      tr.append(cell('td', dateLabel.format(calendarDate(row.day))), cell('td', row.completed), cell('td', row.points));
      return tr;
    }));
  }

  $('taskDay').onchange = event => selectDay(event.target.value);
  $('today').onclick = () => {
    $('taskDay').value = localDay();
    selectDay($('taskDay').value);
  };
  $('addTask').onclick = () => edit();
  for (const name of ['week', 'month']) {
    $(name).onclick = () => {
      period = name;
      for (const option of ['week', 'month']) {
        $(option).classList.toggle('active', option === period);
        $(option).setAttribute('aria-pressed', String(option === period));
      }
      render(records);
    };
  }
  $('taskForm').onsubmit = async event => {
    event.preventDefault();
    const task = {
      id: editing?.id ?? createId(),
      title: normalize($('taskTitle').value),
      day: $('editTaskDay').value,
      completed: editing?.completed ?? false,
    };
    $('taskError').textContent = '';
    await change(() => {
      return db.saveTask(task, Boolean(editing));
    }, message => {
      $('taskError').textContent = message;
    }, () => {
      day = task.day;
      $('taskDay').value = day;
      $('taskEditor').close();
    });
  };
  return {render, get busy() { return busy; }};
}
