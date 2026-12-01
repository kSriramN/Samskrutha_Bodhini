import {normalize} from './domain.js';

export const POINTS = 10;

export function localDay(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calendarDate(day) {
  return new Date(`${day}T12:00:00`);
}

export function shiftDay(day, offset) {
  const date = calendarDate(day);
  date.setDate(date.getDate() + offset);
  return localDay(date);
}

export function validateTask(task) {
  if (!task || typeof task.id !== 'string' || !task.id || task.id.length > 100 ||
      typeof task.title !== 'string' || !normalize(task.title) || task.title.length > 200 ||
      typeof task.day !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(task.day) ||
      !Number.isFinite(calendarDate(task.day).getTime()) || localDay(calendarDate(task.day)) !== task.day ||
      typeof task.completed !== 'boolean') throw Error('Enter a task title and valid date.');
  return task;
}

export function progress(tasks, selectedDay, period, today = localDay()) {
  const counts = new Map();
  for (const task of tasks) {
    if (task.completed) counts.set(task.day, (counts.get(task.day) ?? 0) + 1);
  }
  let streak = 0;
  let day = counts.has(today) ? today : shiftDay(today, -1);
  while (counts.has(day)) {
    streak++;
    day = shiftDay(day, -1);
  }

  let longest=0, run=0, previous=null;
  for(const active of [...counts.keys()].filter(d=>d<=today).sort()){
    run=previous&&shiftDay(previous,1)===active?run+1:1;
    longest=Math.max(longest,run);previous=active;
  }
  const lifetime=[...counts.values()].reduce((a,b)=>a+b,0);
  const date = calendarDate(selectedDay);
  const start = period === 'week'
    ? shiftDay(selectedDay, -((date.getDay() + 6) % 7))
    : selectedDay.slice(0, 8) + '01';
  date.setMonth(date.getMonth() + 1, 0);
  const end = period === 'week' ? shiftDay(start, 6) : localDay(date);
  const days = [];
  let completed = 0;
  for (day = start; day <= end; day = shiftDay(day, 1)) {
    const count = counts.get(day) ?? 0;
    completed += count;
    days.push({day, completed: count, points: count * POINTS});
    if (day === end) break;
  }
  return {streak, longest, lifetime, lifetimePoints:lifetime*POINTS, days, completed, points: completed * POINTS};
}
