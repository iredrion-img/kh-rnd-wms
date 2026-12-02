import React from 'react';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';

const WeekNavigator = ({ currentWeek, onWeekChange, availableWeeks, isAdmin }) => {
  const parseLocalDate = (dateStr) => {
    const [y, m, day] = String(dateStr).split('-').map(Number);
    return new Date(y, m - 1, day);
  };

  const formatLocalDate = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // ISO 주차 및 기준 연도 계산 (12월 말~1월 초 연도 경계 오차 방지)
  const getISOWeekInfo = (dateStr) => {
    const d = parseLocalDate(dateStr);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const isoYear = d.getFullYear();
    const week1 = new Date(isoYear, 0, 4);
    const weekNum = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
    return { year: isoYear, week: weekNum };
  };

  const displayLabel = currentWeek
    ? (() => {
        const { year, week } = getISOWeekInfo(currentWeek);
        return `${year}년 ${week}주차`;
      })()
    : '로딩 중...';

  const getWeekOffset = (dateStr, offsetDays) => {
    if (!dateStr) return '';
    const d = parseLocalDate(dateStr);
    if (isNaN(d)) return dateStr;
    d.setDate(d.getDate() + offsetDays);
    return formatLocalDate(d);
  };

  const handlePrev = () => {
    onWeekChange(getWeekOffset(currentWeek, -7));
  };

  const handleNext = () => {
    onWeekChange(getWeekOffset(currentWeek, 7));
  };

  return (
    <div className="flex items-center gap-3 bg-white p-1.5 px-3 rounded-full border border-gray-200 shadow-sm">
      <CalendarDays className="w-4 h-4 text-primary ml-1" />
      
      <button 
        onClick={handlePrev}
        className="p-1 rounded-full hover:bg-gray-100 transition-colors"
      >
        <ChevronLeft className="w-4 h-4 text-gray-600" />
      </button>
      
      <span className="text-sm font-semibold text-gray-800 min-w-[140px] text-center select-none tracking-tight">
        {displayLabel}
      </span>
      
      <button 
        onClick={handleNext}
        className="p-1 rounded-full hover:bg-gray-100 transition-colors"
      >
        <ChevronRight className="w-4 h-4 text-gray-600" />
      </button>
    </div>
  );
};

export default WeekNavigator;
