import React, { useState, useEffect, useMemo } from 'react';
import { Pencil, Trash2, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';

const PRIORITY_COLORS = {
  '높음': 'bg-red-100 text-red-700 border-red-200',
  '중간': 'bg-yellow-100 text-yellow-700 border-yellow-200',
  '낮음': 'bg-blue-100 text-blue-700 border-blue-200',
};

const STATUS_COLORS = {
  '계획': 'bg-blue-100 text-blue-700 border-blue-200',
  '완료': 'bg-green-100 text-green-700 border-green-200',
  '진행 중': 'bg-indigo-100 text-indigo-700 border-indigo-200',
  '보류': 'bg-gray-100 text-gray-700 border-gray-200',
  '타절': 'bg-red-100 text-red-700 border-red-200',
};

const TaskTable = ({ tasks, team, onEdit, onDelete, currentUser, isAdmin, hideActions, isFullscreenMode, highlightedTaskId, onHighlight }) => {
  const isProject = team === '프로젝트 추진 및 수행 현황';
  const isSchedule = team === '주간일정';
  const isNotice = team === '공지사항';

  const [usersInfo, setUsersInfo] = useState([]);
  // 프로젝트 추진 및 수행 현황 정렬 상태 (기본: 분류 코드 내림차순 = 최신 등록이 맨 위)
  const [projectSort, setProjectSort] = useState({ key: 'code', dir: 'desc' });

  useEffect(() => {
    fetch('/api/users')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setUsersInfo(data);
      })
      .catch(err => console.error('Failed to fetch users in TaskTable', err));
  }, []);

  const handleProjectSort = (key) => {
    setProjectSort(prev => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      // 분류 코드·용역비는 내림차순(최신/큰 값 우선), 나머지는 오름차순(가나다순) 기본
      return { key, dir: (key === 'code' || key === 'bim_cost') ? 'desc' : 'asc' };
    });
  };

  const parseBimCost = (raw) => {
    if (raw === null || raw === undefined) return null;
    const str = String(raw).replace(/,/g, '').trim();
    if (!str) return null;
    const match = str.match(/-?\d+(\.\d+)?/);
    if (!match) return null;
    let num = parseFloat(match[0]);
    if (str.includes('억')) num *= 100000000;
    else if (str.includes('천만')) num *= 10000000;
    else if (str.includes('백만')) num *= 1000000;
    else if (str.includes('만')) num *= 10000;
    else if (str.includes('천')) num *= 1000;
    return num;
  };

  const sortedProjectTasks = useMemo(() => {
    if (!isProject || !Array.isArray(tasks)) return tasks || [];
    const { key, dir } = projectSort;
    const factor = dir === 'asc' ? 1 : -1;

    return [...tasks].sort((a, b) => {
      if (key === 'bim_cost') {
        const numA = parseBimCost(a.bim_cost);
        const numB = parseBimCost(b.bim_cost);
        if (numA === null && numB === null) return 0;
        if (numA === null) return 1; // 빈값/미정은 항상 하단
        if (numB === null) return -1;
        if (numA !== numB) return (numA - numB) * factor;
      } else {
        const getVal = (item) => {
          if (key === 'code') return (item.project_code || item.sub_no || '').trim();
          if (key === 'manager') return (item.display_manager || item.manager || '').trim();
          return (item[key] || '').trim();
        };
        const valA = getVal(a);
        const valB = getVal(b);
        if (!valA && !valB) return 0;
        if (!valA) return 1; // 빈값은 항상 하단
        if (!valB) return -1;
        const cmp = valA.localeCompare(valB, 'ko', { numeric: true });
        if (cmp !== 0) return cmp * factor;
      }
      // 동률일 경우 분류 코드 내림차순으로 안정 정렬
      const codeA = (a.project_code || a.sub_no || '').trim();
      const codeB = (b.project_code || b.sub_no || '').trim();
      return codeB.localeCompare(codeA, 'ko', { numeric: true });
    });
  }, [isProject, tasks, projectSort]);


  if (!tasks || tasks.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-gray-400">
        <p className="text-lg">등록된 데이터가 없습니다.</p>
        <p className="text-sm mt-1">우측 상단의 '업무 추가' 버튼을 눌러보세요.</p>
      </div>
    );
  }

  const formatMethod = (method) => {
    if (!method) return '';
    const bases = ["직접수행(합사)", "직접수행", "외주", "미정", "수행예정", "추진중"];
    
    // Handle cases where comma exists before or inside parentheses
    const parentheticalMatch = method.match(/^(.*?)\s*,?\s*\((.*)\)\s*$/);
    if (parentheticalMatch) {
      let bStr = parentheticalMatch[1].trim().replace(/,$/, '').trim();
      const dStr = parentheticalMatch[2].trim();
      
      const foundBases = [];
      let tempBStr = bStr;
      bases.forEach(base => {
        const idx = bStr.indexOf(base);
        if (idx !== -1) {
          foundBases.push({ base, idx });
          tempBStr = tempBStr.replace(base, '').trim();
        }
      });
      foundBases.sort((a, b) => a.idx - b.idx);
      const remainingB = tempBStr.replace(/[, ]+/g, ' ').trim();
      
      const parsedBases = foundBases.map(item => item.base);
      if (remainingB) parsedBases.push(remainingB);
      
      const b = parsedBases.join(', ');
      return b && dStr ? `${b} (${dStr})` : (b || dStr);
    }

    let tempStr = method;
    const selectedBases = [];
    bases.forEach(base => {
      const idx = method.indexOf(base);
      if (idx !== -1) {
        selectedBases.push({ base, idx });
        tempStr = tempStr.replace(base, '').trim();
      }
    });
    selectedBases.sort((a, b) => a.idx - b.idx);

    const details = tempStr.split(',').map(s => s.trim()).filter(Boolean);
    const baseStr = selectedBases.map(item => item.base).join(', ');
    const detailStr = details.join(', ');
    if (baseStr && detailStr) return `${baseStr} (${detailStr})`;
    return baseStr || method;
  };

  const getCondensedTags = (namesList) => {
     if (!namesList || namesList.length === 0 || usersInfo.length === 0) return namesList;
     let tags = [];
     let remaining = new Set(namesList);
     const GROUPS = ['스마트 기술 개발팀', '디지털 기술 연구팀', '인프라 BIM팀', 'AI 응용팀'];
     const normalizeDept = (dept) => (dept || '').replace(/\s+/g, '');
     
     const allUsers = usersInfo.map(u => u.name);
     if (allUsers.length > 0 && allUsers.every(name => remaining.has(name))) {
         return ['All'];
     }
     
     GROUPS.forEach(group => {
         const groupUsers = usersInfo.filter(u => normalizeDept(u.department) === normalizeDept(group)).map(u => u.name);
         if (groupUsers.length > 0 && groupUsers.every(name => remaining.has(name))) {
             tags.push(group);
             groupUsers.forEach(name => remaining.delete(name));
         }
     });
     remaining.forEach(name => tags.push(name));
     return tags;
  };

  const formatAssignees = (assignees) => {
    if (!assignees) return '';
    const names = assignees.split(',').map(n => n.trim()).filter(Boolean);
    const condensedNames = getCondensedTags(names);

    const rows = [];
    let buffer = [];
    const flushBuffer = () => {
      if (buffer.length > 0) {
        rows.push(buffer.join(', '));
        buffer = [];
      }
    };

    condensedNames.forEach((item) => {
      // 팀명 등 긴 항목(5자 이상)은 단독 줄에 배치하여 인접 열 침범 방지
      if (item.length >= 5) {
        flushBuffer();
        rows.push(item);
      } else {
        buffer.push(item);
        if (buffer.length === 2) {
          flushBuffer();
        }
      }
    });
    flushBuffer();

    return (
      <div className="flex flex-col items-center justify-center gap-0.5 leading-snug">
        {rows.map((row, idx) => (
          <div key={idx} className="whitespace-normal break-keep max-w-full">
            {row}
          </div>
        ))}
      </div>
    );
  };

  // --- 주간일정 뷰 ---
  if (isSchedule) {
    return (
      <table className="w-full text-sm text-left schedule-table">
        <thead className="text-xs text-gray-500 uppercase">
          <tr className="divide-x divide-gray-200">
            <th className="px-4 py-3 rounded-tl-lg sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] w-20 whitespace-nowrap text-center">구분</th>
            <th className="px-4 py-3 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] w-28 whitespace-nowrap text-center">수행인원</th>
            <th className="px-4 py-3 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] w-28 whitespace-nowrap text-center">시작예정</th>
            <th className="px-4 py-3 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] w-28 whitespace-nowrap text-center">종료예정</th>
            <th className="px-4 py-3 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">상세내용</th>
            <th className="px-4 py-3 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] w-44 whitespace-nowrap text-center">비고</th>
            {!hideActions && <th className="px-4 py-3 w-24 text-center rounded-tr-lg sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)]">관리</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {tasks.map(t => (
            <tr 
              key={t.id} 
              onClick={() => isFullscreenMode && onHighlight && onHighlight(prev => prev === String(t.id) ? null : String(t.id))}
              className={`transition-colors divide-x divide-gray-200 ${isFullscreenMode ? 'cursor-pointer' : ''} ${isFullscreenMode && highlightedTaskId === String(t.id) ? 'bg-blue-50 hover:bg-blue-100/50 highlighted-row' : 'bg-white hover:bg-gray-50/50'}`}
            >
              <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap text-center">{t.schedule_type}</td>
              <td className="px-4 py-3 text-gray-600 font-bold text-center assignee-cell">{formatAssignees(t.display_assignees || t.assignees)}</td>
              <td className="px-4 py-3 text-gray-500 whitespace-nowrap text-center">{t.start_date}</td>
              <td className="px-4 py-3 text-gray-500 whitespace-nowrap text-center">{t.end_date}</td>
              <td className="px-4 py-3 font-medium whitespace-pre-wrap">{t.content}</td>
              <td className="px-4 py-3 text-gray-500 whitespace-pre-wrap">{t.location}</td>
              {!hideActions && (
                <td className="px-4 py-3 text-center whitespace-nowrap">
                  <button onClick={() => onEdit(t)} className="p-1 text-gray-400 hover:text-primary transition-colors"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => onDelete(t)} className="p-1 text-gray-400 hover:text-red-500 transition-colors ml-1"><Trash2 className="w-4 h-4" /></button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  // --- 프로젝트 추진 및 수행 현황 뷰 ---
  if (isProject) {
    const renderSortableHeader = (label, sortKey, extraClass = '') => {
      const isActive = projectSort.key === sortKey;
      return (
        <th
          onClick={() => handleProjectSort(sortKey)}
          title={`${label} 기준으로 정렬 (${isActive && projectSort.dir === 'asc' ? '내림차순으로 전환' : '오름차순으로 전환'})`}
          className={`px-4 py-3 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center cursor-pointer select-none hover:bg-gray-100 transition-colors ${extraClass}`}
        >
          <div className="inline-flex items-center justify-center gap-1">
            <span className={isActive ? 'text-primary font-extrabold' : ''}>{label}</span>
            {isActive ? (
              projectSort.dir === 'asc'
                ? <ArrowUp className="w-3.5 h-3.5 text-primary shrink-0" />
                : <ArrowDown className="w-3.5 h-3.5 text-primary shrink-0" />
            ) : (
              <ArrowUpDown className="w-3.5 h-3.5 text-gray-300 shrink-0" />
            )}
          </div>
        </th>
      );
    };

    return (
      <table className="w-full text-sm text-left project-table">
        <thead className="text-xs text-gray-500 uppercase">
          <tr className="divide-x divide-gray-200">
            {renderSortableHeader('분류 코드', 'code', 'rounded-tl-lg')}
            {renderSortableHeader('프로젝트명', 'project_name', 'min-w-[200px]')}
            {renderSortableHeader('수행방식', 'method')}
            {renderSortableHeader('BIM용역비', 'bim_cost')}
            {renderSortableHeader('설계담당부서', 'dept')}
            {renderSortableHeader('담당자', 'manager')}
            <th className="px-4 py-3 min-w-[200px] sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">수행현황</th>
            {!hideActions && <th className="px-4 py-3 w-24 text-center rounded-tr-lg sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)]">관리</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {sortedProjectTasks.map(t => (
            <tr 
              key={t.id} 
              onClick={() => isFullscreenMode && onHighlight && onHighlight(prev => prev === String(t.id) ? null : String(t.id))}
              className={`transition-colors divide-x divide-gray-200 ${isFullscreenMode ? 'cursor-pointer' : ''} ${isFullscreenMode && highlightedTaskId === String(t.id) ? 'bg-blue-50 hover:bg-blue-100/50 highlighted-row' : 'bg-white hover:bg-gray-50/50'}`}
            >
              <td className="px-4 py-3 text-gray-500 font-mono text-xs font-bold bg-gray-50/30 text-center">{t.project_code || t.sub_no}</td>
              <td className="px-4 py-3 font-bold whitespace-pre-wrap text-gray-900">{t.project_name}</td>
              <td className="px-4 py-3 text-center">{formatMethod(t.method)}</td>
              <td className="px-4 py-3 whitespace-nowrap text-center">{t.bim_cost}</td>
              <td className="px-4 py-3 text-center">{t.dept}</td>
              <td className="px-4 py-3 font-bold text-center assignee-cell">{formatAssignees(t.display_manager || t.manager)}</td>
              <td className="px-4 py-3 whitespace-pre-wrap">{t.status_detail}</td>
                {!hideActions && (
                  <td className="px-4 py-3 text-center whitespace-nowrap">
                    <button onClick={() => onEdit(t)} className="p-1 text-gray-400 hover:text-primary transition-colors"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => onDelete(t)} className="p-1 text-gray-400 hover:text-red-500 transition-colors ml-1"><Trash2 className="w-4 h-4" /></button>
                  </td>
                )}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  // --- 일반 업무 현황 뷰 ---
  const isResearchTeam = ['스마트 기술 개발팀', '디지털 기술 연구팀', 'AI 응용팀', '인프라 BIM팀', '연구과제'].includes(team);
  const showMeetingResult = isResearchTeam;

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return dateStr.slice(2).replace(/-/g, '. ');
  };

  return (
    <table className={`w-full text-sm text-left weekly-tasks-table ${!showMeetingResult ? 'has-no-meeting-result' : ''}`}>
      <thead className="text-xs text-gray-500 uppercase">
        <tr className="divide-x divide-gray-200">
          {!isNotice && <th className="px-3 py-3 w-28 rounded-tl-lg sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">업무코드</th>}
          {!isNotice && <th className="px-3 py-3 w-32 sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">수행인원</th>}
          {!isNotice && <th className="px-3 py-3 w-24 text-center sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">진행 상태</th>}
          <th className="px-3 py-3 w-28 text-center sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">시작일</th>
          <th className="px-3 py-3 w-28 text-center sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">마감일</th>
          {showMeetingResult && <th className="px-3 py-3 w-48 text-center sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] text-center">공유회의/결과보고</th>}
          <th className={`px-3 py-3 min-w-[300px] sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)] ${isNotice ? 'rounded-tl-lg' : ''} text-center`}>주요내용</th>
          {!hideActions && <th className="px-3 py-3 w-20 text-center rounded-tr-lg sticky top-0 bg-gray-50 z-10 shadow-[0_1px_0_rgba(200,200,200,0.5)]">관리</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {tasks.map(t => {
          return (
            <tr 
              key={t.id} 
              onClick={() => isFullscreenMode && onHighlight && onHighlight(prev => prev === String(t.id) ? null : String(t.id))}
              className={`transition-colors divide-x divide-gray-200 ${isFullscreenMode ? 'cursor-pointer' : ''} ${isFullscreenMode && highlightedTaskId === String(t.id) ? 'bg-blue-50 hover:bg-blue-100/50 highlighted-row' : 'bg-white hover:bg-gray-50/50'}`}
            >
              {!isNotice && <td className="px-3 py-3 text-xs text-gray-400 font-mono text-center">{t.task_code}</td>}
              {!isNotice && <td className="px-3 py-3 text-gray-600 font-bold leading-tight text-center assignee-cell">{formatAssignees(t.display_assignees || t.assignees)}</td>}
              
              {!isNotice && <td className="px-3 py-3 text-center">
                <span className={`px-2 py-1 text-[11px] font-bold rounded-md border whitespace-nowrap ${STATUS_COLORS[t.status] || STATUS_COLORS['보류']}`}>
                  {t.status || '진행 중'}
                </span>
              </td>}

              <td className="px-3 py-3 text-xs text-gray-500 text-center whitespace-nowrap">
                {formatDate(t.start_date)}
              </td>
              <td className="px-3 py-3 text-xs text-gray-500 text-center whitespace-nowrap">
                {formatDate(t.end_date)}
              </td>

              {showMeetingResult && (
                <td className="px-3 py-3 text-xs text-gray-500 text-center whitespace-nowrap">
                  {formatDate(t.meeting_result)}
                </td>
              )}
              
              <td className="pl-7 pr-3 py-3 text-gray-900 whitespace-pre-wrap font-medium">{t.content}</td>

              {!hideActions && (
                <td className="px-3 py-3 text-center whitespace-nowrap">
                  <button onClick={() => onEdit(t)} className="p-1.5 text-gray-400 hover:text-primary transition-colors"><Pencil className="w-4 h-4" /></button>
                  <button 
                    onClick={(e) => { 
                      e.stopPropagation();
                      onDelete(t); 
                    }} 
                    className="p-1.5 text-gray-400 hover:text-red-500 transition-colors ml-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

export default TaskTable;
