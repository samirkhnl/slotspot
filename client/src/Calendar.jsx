import { useState } from 'react';
import { todayDate } from './shared.js';

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// 2026, 11, 8 -> "2026-12-08" (month 0 = January)
function makeDate(year, month, day) {
  let m = String(month + 1);
  let d = String(day);
  if (m.length === 1) m = '0' + m;
  if (d.length === 1) d = '0' + d;
  return year + '-' + m + '-' + d;
}

// One month calendar, used on the home page and the booking page.
// props:
//   picked         the picked day, like "2026-12-08"
//   onPick         runs when a day is clicked
//   isClosed       says if a day can't be booked (shop or barber closed)
//   canChangeMonth true = show arrows to go to other months
function Calendar(props) {
  const today = todayDate();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)) - 1);

  // empty boxes before the 1st, then 1, 2, 3 ... then empty boxes to finish the last row
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const boxes = [];
  for (let i = 0; i < firstWeekday; i++) boxes.push('');
  for (let day = 1; day <= daysInMonth; day++) boxes.push(makeDate(year, month, day));
  while (boxes.length % 7 !== 0) boxes.push('');

  function nextMonth() {
    if (month === 11) {
      setMonth(0);
      setYear(year + 1);
    } else {
      setMonth(month + 1);
    }
  }

  function prevMonth() {
    if (month === 0) {
      setMonth(11);
      setYear(year - 1);
    } else {
      setMonth(month - 1);
    }
  }

  // can't go back before this month
  const isThisMonth = makeDate(year, month, 1) === today.slice(0, 8) + '01';

  // past days and closed days can't be clicked
  function canPick(date) {
    return date >= today && !props.isClosed(date);
  }

  // picks the style for one day
  function dayClass(date) {
    let name = 'cal-day';
    if (!canPick(date)) name = name + ' off-day';
    if (date === today) name = name + ' today-day';
    if (date === props.picked) name = name + ' picked-day';
    return name;
  }

  return (
    <div>
      {/* month name, with arrows on the booking page */}
      <div className="cal-top">
        {props.canChangeMonth && (
          <button className="month-btn" onClick={prevMonth} disabled={isThisMonth} aria-label="previous month">
            <img src="/images/icons/chevron-left.svg" alt="" />
          </button>
        )}
        <p className="cal-month">
          {MONTH_NAMES[month]} {year}
        </p>
        {props.canChangeMonth && (
          <button className="month-btn" onClick={nextMonth} aria-label="next month">
            <img src="/images/icons/chevron-right.svg" alt="" />
          </button>
        )}
      </div>

      <div className="calendar">
        {DAY_LETTERS.map((letter, i) => (
          <span key={i} className="cal-head">
            {letter}
          </span>
        ))}
        {boxes.map((date, i) => {
          if (date === '') return <span key={i} className="cal-empty"></span>;
          return (
            <button key={date} className={dayClass(date)} onClick={() => props.onPick(date)} disabled={!canPick(date)}>
              {Number(date.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default Calendar;
