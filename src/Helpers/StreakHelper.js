import { isDaySuccessful, isLimitHabit } from "./HabitHelper.js";

export function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Walks the habit's scheduled days in [startDate, endDate], clamped to the
// habit's creation date, and tallies how many met the goal. `totalValue` sums
// logged values across those days (unlogged days count as 0).
export function summarizeRange(habit, completions, startDate, endDate) {
  const byDate = new Map(
    completions.filter((c) => c.habit_id === habit.id).map((c) => [c.date, c]),
  );
  const created = startOfDay(habit.createdAt);
  const curr = startOfDay(startDate);
  if (curr < created) curr.setTime(created.getTime());
  const end = startOfDay(endDate);

  let scheduledDays = 0;
  let successfulDays = 0;
  let totalValue = 0;
  while (curr <= end) {
    if (habit.recurrence.days.includes(curr.getDay())) {
      const completion = byDate.get(formatDate(curr));
      scheduledDays++;
      if (isDaySuccessful(habit, completion)) successfulDays++;
      totalValue += Number(completion?.value ?? 0);
    }
    curr.setDate(curr.getDate() + 1);
  }
  return { scheduledDays, successfulDays, totalValue };
}

// Computes current/longest streaks for a habit given its full completion history.
// `today` is treated specially: if it's a scheduled day that hasn't been
// completed yet, the streak is left intact (the day isn't over yet) instead
// of being reported as broken. For limit habits, today only breaks the streak
// once the limit has been exceeded; staying under doesn't extend it until the
// day is over.
export function findStreaks(habit, completions, today = new Date()) {
  const normalizedToday = new Date(today);
  normalizedToday.setHours(0, 0, 0, 0);

  const limit = isLimitHabit(habit);
  const completionByDate = new Map(
    completions.filter((c) => c.habit_id === habit.id).map((c) => [c.date, c]),
  );
  // Goal habits keep their original rule: any record on the day counts.
  const isSuccess = (date) => {
    const completion = completionByDate.get(formatDate(date));
    return limit ? isDaySuccessful(habit, completion) : completion != null;
  };
  const parts = habit.createdAt.split("T")[0].split("-");
  const curr = new Date(parts[0], parts[1] - 1, parts[2]);

  let streak = 0;
  let longestStreak = 0;
  let longestStreakStart = null;
  let longestStreakEnd = null;
  let streakStart = null;
  let streakEnd = null;

  while (curr < normalizedToday) {
    const scheduled = habit.recurrence.days.includes(curr.getDay());
    const completed = isSuccess(curr);

    if (scheduled && completed && streak > 0) {
      streak += 1;
      streakEnd = new Date(curr);
    } else if (scheduled && !completed && streak > 0) {
      streak = 0;
      streakEnd = new Date(curr);
      streakStart = null;
    } else if (scheduled && completed && streak === 0) {
      streakStart = new Date(curr);
      streakEnd = new Date(curr);
      streak += 1;
    }

    if (longestStreak <= streak) {
      longestStreak = streak;
      longestStreakStart = streakStart;
      longestStreakEnd = streakEnd;
    }

    curr.setDate(curr.getDate() + 1);
  }

  if (
    curr.getTime() === normalizedToday.getTime() &&
    habit.recurrence.days.includes(normalizedToday.getDay())
  ) {
    const todaySuccess = isSuccess(normalizedToday);
    if (!limit && todaySuccess) {
      if (streak === 0) streakStart = new Date(normalizedToday);
      streakEnd = new Date(normalizedToday);
      streak += 1;
    } else if (limit && !todaySuccess) {
      streak = 0;
      streakStart = null;
    }
  }

  if (longestStreak <= streak) {
    longestStreak = streak;
    longestStreakStart = streakStart;
    longestStreakEnd = streakEnd;
  }

  return {
    currentStreak: streak,
    currentStreakStart: streakStart,
    longestStreak: longestStreak,
    longestStreakStart: longestStreakStart,
    longestStreakEnd: longestStreakEnd,
  };
}
