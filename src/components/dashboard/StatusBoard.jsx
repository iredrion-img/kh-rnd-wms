import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Maximize2, Minimize2, RefreshCw, X, Pencil, PlusCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import TaskFormModal from '../weeklyMeeting/TaskFormModal';
import { isMemberActiveOnDate } from '../../utils/userDates';

const getISOWeekString = (d = new Date()) => {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay()||7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1));
  const weekNo = Math.ceil(( ( (d - yearStart) / 86400000) + 1)/7);
  return `${d.getUTCFullYear()}-W${weekNo.toString().padStart(2, '0')}`;
};

// 현황판 카테고리 → TaskFormModal 기본값 매핑
const CATEGORY_DEFAULTS = {
  '외근/출장': { schedule_type: '업무협의', content: '' },
  '공가/교육': { schedule_type: '교육',     content: '' },
  '휴가':      { schedule_type: '휴가',     content: '' },
  '반차':      { schedule_type: '휴가',     content: '오전반차' },
  '합사':      { schedule_type: '합사',     content: '' },
  '외출':      { schedule_type: '외출',     content: '외출' },
};

// 오늘 날짜의 week_start(월요일) 계산 (YYYY-MM-DD)
const getTodayWeekStart = () => {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diffToMon);
  return monday.toISOString().slice(0, 10);
};

const StatusBoard = ({ currentUser, isModal = false, onClose = () => {} }) => {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [schedules, setSchedules] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [addingCategory, setAddingCategory] = useState(null); // 새 일정 추가 카테고리
  const [taskToDelete, setTaskToDelete] = useState(null);     // 삭제 확인 대상
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [orderTarget, setOrderTarget] = useState(() => localStorage.getItem('kh_order_target') || '6,200');
  const [collectionTarget, setCollectionTarget] = useState(() => localStorage.getItem('kh_collection_target') || '4,500');

  const boardRef = React.useRef(null);

  useEffect(() => {
    const handleVisibilityChange = () => { if (!document.hidden) setRefreshTrigger(p => p+1); };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    const interval = setInterval(() => {
      if (!document.hidden) setRefreshTrigger(p => p + 1);
    }, 15000); 

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const queryDate = selectedDate;
      const dayOfWeek = queryDate.getDay();
      const diffToMon = (dayOfWeek === 0) ? -6 : 1 - dayOfWeek;
      const monday = new Date(queryDate);
      monday.setDate(queryDate.getDate() + diffToMon);
      const weekStr = monday.toISOString().slice(0, 10);

      const [usersRes, schedRes] = await Promise.all([
        fetch('/api/users'),
        fetch(`/api/weekly-schedule?week=${weekStr}`)
      ]);
      const usersData = await usersRes.json();
      const schedData = await schedRes.json();

      setUsers(Array.isArray(usersData) ? usersData : []);
      
      const queryDateStr = format(queryDate, 'yyyy-MM-dd');
      
      const todayScheds = (Array.isArray(schedData) ? schedData : []).filter(s => {
        const start = s.start_date || '9999-12-31';
        const end = s.end_date || s.start_date || '9999-12-31';
        const isToday = start <= queryDateStr && queryDateStr <= end;
        
        // 장소에 'R&D센터'가 포함된 경우 현황판에서 제외 (공백, 대소문자 무시)
        const loc = (s.location || '').replace(/\s+/g, '').toLowerCase();
        const isRnDCenter = loc.includes('r&d센터');
        
        return isToday && !isRnDCenter;
      });

      setSchedules(todayScheds);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [refreshTrigger, selectedDate]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (boardRef.current) {
        boardRef.current.requestFullscreen().catch(err => {
          console.error(`Error attempting to enable fullscreen: ${err.message}`);
        });
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // ── 기존 일정 수정 저장 (기존 로직 유지) ──
  const handleSaveEdit = async (taskData) => {
    let url = '/api/weekly-schedule';
    if (editingTask && editingTask.id) url += `/${editingTask.id}`;
    
    await fetch(url, {
      method: editingTask ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...taskData, team: '주간일정' }),
    });
    setEditingTask(null);
    setRefreshTrigger(p => p + 1);
  };

  // ── 현황판 모달에서 삭제 요청 시 확인 모달 열기 ──
  const handleDeleteRequest = (task) => {
    setTaskToDelete(task);
    setEditingTask(null); // 수정 모달 먼저 닫기
  };

  // ── 삭제 확인 후 실제 삭제 ──
  const handleConfirmDelete = async () => {
    if (!taskToDelete?.id) return;
    try {
      await fetch(`/api/weekly-schedule/${taskToDelete.id}`, { method: 'DELETE' });
    } catch (e) {
      console.error('[StatusBoard] delete error:', e);
    } finally {
      setTaskToDelete(null);
      setRefreshTrigger(p => p + 1);
    }
  };

  // ── 신규 일정 추가 저장 (현황판 → 주간일정 + 타임시트 연동) ──
  const handleSaveNew = async (taskData) => {
    try {
      // 1. 주간공정회의 주간일정에 저장
      await fetch('/api/weekly-schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...taskData, team: '주간일정' }),
      });

      // 2. 휴가/반차 카테고리인 경우 → 타임시트에도 자동 등록
      if (addingCategory === '휴가' || addingCategory === '반차') {
        const assigneeList = (taskData.assignees || '')
          .split(',').map(s => s.trim()).filter(Boolean);
        const hours = addingCategory === '반차' ? 4 : 8;
        const projectName = addingCategory === '반차' ? '반차' : '연차';
        const targetDate = taskData.start_date;

        if (targetDate && assigneeList.length > 0) {
          await Promise.all(assigneeList.map(emp =>
            fetch('/api/timesheets/leave', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ employee: emp, date: targetDate, hours, project_name: projectName }),
            })
          ));
        }
      }
    } catch (e) {
      console.error('[StatusBoard] handleSaveNew error:', e);
    } finally {
      setAddingCategory(null);
      setRefreshTrigger(p => p + 1);
    }
  };

  const handleEditClick = (task) => {
    const originalTask = schedules.find(s => s.id === task.id);
    if(originalTask) {
        setEditingTask(originalTask);
    }
  };

  // Parsing logic (기존 유지)
  const categorized = useMemo(() => {
    const results = {
      '외근/출장': [],
      '공가/교육': [],
      '휴가': [],
      '반차': [],
      '합사': [],
      '외출': []
    };

    schedules.forEach(sch => {
      const type = sch.schedule_type || '';
      const content = sch.content || '';
      const assignees = sch.assignees ? sch.assignees.split(',').map(s=>s.trim()).filter(Boolean) : [];

      assignees.forEach(name => {
        const entry = { name, ...sch };
        
        if (type === '외출' || content.includes('외출')) {
           results['외출'].push(entry);
        } 
        else if (type === '합사') {
           results['합사'].push(entry);
        }
        else if (type === '휴가') {
           if (content === '오전반차' || content === '오후반차' || content.includes('반차') || content.includes('오전') || content.includes('오후')) {
              entry.period = (content.includes('오후') || content === '오후반차') ? '오후' : '오전';
              results['반차'].push(entry);
           } else {
              results['휴가'].push(entry);
           }
        }
        else if (type === '교육' || type === '세미나' || type === '공가') {
           results['공가/교육'].push(entry);
        }
        else if ((type && !['합사', '휴가', '세미나', '교육', '외출', '기타', '공가'].includes(type)) || content.includes('외근') || content.includes('출장')) {
           results['외근/출장'].push(entry);
        }
      });
    });

    return results;
  }, [schedules]);

  const displayStr = format(selectedDate, 'yyyy. MM. dd eeee', { locale: ko });
  const inputVal = format(selectedDate, 'yyyy-MM-dd');

  const activeUsers = useMemo(
    () => users.filter(u => isMemberActiveOnDate(u, inputVal)),
    [users, inputVal]
  );

  const totalUsersCount = activeUsers.length > 0 ? activeUsers.length : 20;
  const uniqueOutUsers = new Set();
  
  // 현재 시간이 13:30 이후인지 판단 (현인원 계산용)
  const now = new Date();
  const isAfternoon = now.getHours() > 13 || (now.getHours() === 13 && now.getMinutes() >= 30);

  Object.entries(categorized).forEach(([category, arr]) => {
    arr.forEach(item => {
      if (category === '반차') {
        const period = item.period; // '오전' 또는 '오후'
        if (period === '오전' && isAfternoon) {
          // 13:30 이후: 오전 반차자는 출근함 (차감하지 않음)
          return;
        }
        if (period === '오후' && !isAfternoon) {
          // 13:30 이전: 오후 반차자는 아직 근무 중 (차감하지 않음)
          return;
        }
      }
      uniqueOutUsers.add(item.name);
    });
  });

  const outUsersNum = uniqueOutUsers.size;
  const presentUsersNum = totalUsersCount - outUsersNum;
  
  const handlePrevDay = () => {
      setSelectedDate(prev => {
          const next = new Date(prev);
          next.setDate(next.getDate() - 1);
          return next;
      });
  };
  const handleNextDay = () => {
      setSelectedDate(prev => {
          const next = new Date(prev);
          next.setDate(next.getDate() + 1);
          return next;
      });
  };
  const handleDateChange = (e) => {
      const nextDate = new Date(e.target.value);
      if (!isNaN(nextDate.getTime())) {
          setSelectedDate(nextDate);
      }
  };

  const getCondensedTags = (namesList) => {
     if (!namesList || namesList.length === 0 || activeUsers.length === 0) return namesList;
     let tags = [];
     let remaining = new Set(namesList);
     const GROUPS = ['스마트 기술 개발팀', '디지털 기술 연구팀', '인프라 BIM팀', 'AI 응용팀'];
     const normalizeDept = (dept) => (dept || '').replace(/\s+/g, '');
     
     const allUsers = activeUsers.map(u => u.name);
     if (allUsers.length > 0 && allUsers.every(name => remaining.has(name))) {
         return ['All'];
     }
     
     GROUPS.forEach(group => {
         const groupUsers = activeUsers.filter(u => normalizeDept(u.department) === normalizeDept(group)).map(u => u.name);
         if (groupUsers.length > 0 && groupUsers.every(name => remaining.has(name))) {
             tags.push(group);
             groupUsers.forEach(name => remaining.delete(name));
         }
     });
     remaining.forEach(name => tags.push(name));
     return tags;
  };

  // ── 섹션 렌더링 (헤더에 [+] 버튼 추가) ──
  const renderSection = (title, items, borderClass, textClass) => {
    const visualItems = [];
    const groupedById = items.reduce((acc, item) => {
        const key = item.id || Math.random().toString();
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
    }, {});

    Object.values(groupedById).forEach(group => {
        const sch = group[0];
        const names = group.map(i => i.name);
        
        // Use database saved display string if available (bulletproof)
        if (sch.display_assignees) {
            const displayTags = sch.display_assignees.split(',').map(s=>s.trim()).filter(Boolean);
            displayTags.forEach(tag => {
                let count = 1;
                if (tag === 'All') count = users.length;
                else {
                    const normalizeDept = (dept) => (dept || '').replace(/\s+/g, '');
                    const teamUsers = users.filter(u => normalizeDept(u.department) === normalizeDept(tag));
                    if (teamUsers.length > 0) count = teamUsers.length;
                }
                visualItems.push({
                   ...sch,
                   name: count > 1 ? `${tag} (${count}인)` : tag,
                   isGroup: count > 1,
                   originalId: sch.id
                });
            });
            return;
        }

        // Fallback to dynamic condensation for old tasks
        const condensedNames = getCondensedTags(names);
        
        if (condensedNames.length < names.length && condensedNames.length > 0) {
           condensedNames.forEach(cName => {
               let count = 1;
               if (cName === 'All') count = users.length;
               else {
                   const normalizeDept = (dept) => (dept || '').replace(/\s+/g, '');
                   const teamUsers = users.filter(u => normalizeDept(u.department) === normalizeDept(cName));
                   if (teamUsers.length > 0) count = teamUsers.length;
               }
               
               visualItems.push({
                   ...group[0],
                   name: count > 1 ? `${cName} (${count}인)` : cName,
                   isGroup: count > 1,
                   originalId: group[0].id
               });
           });
        } else {
           visualItems.push(...group);
        }
    });

    return (
      <div className={`border-2 ${borderClass} rounded-2xl flex flex-col bg-white overflow-hidden shadow-sm h-full`}>
        <div className={`px-4 py-3 flex justify-between items-center border-b ${borderClass}`}>
          <h3 className={`font-bold ${textClass}`}>{title}</h3>
          <div className="flex items-center gap-2">
            <span className={`font-semibold ${textClass} bg-white px-2 py-0.5 rounded-full border ${borderClass} text-sm`}>
              {items.length} 인
            </span>
            <button
              onClick={() => setAddingCategory(title)}
              className={`${textClass} opacity-50 hover:opacity-100 transition-opacity`}
              title={`${title} 일정 추가`}
            >
              <PlusCircle size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 p-2 grid gap-2 auto-rows-max overflow-y-auto min-h-[150px]">
          {visualItems.map((item, idx) => (
            <div key={`${item.id}-${idx}`} 
                 className={`p-2.5 rounded-xl border border-gray-100 bg-gray-50 flex flex-col gap-1 mx-1 hover:border-${borderClass.split('-')[1]}-300 transition-colors group cursor-pointer relative`}
                 onClick={() => handleEditClick(item)}
                 title="일정 수정하기"
            >
              <div className="flex justify-between items-start">
                 <span className="font-bold text-gray-800 flex items-center gap-1.5">
                    {item.name}
                    {item.period && <span className="px-1.5 py-0.5 bg-gray-200 text-gray-700 rounded text-[10px]">{item.period}</span>}
                 </span>
                 <Pencil size={12} className="text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              
              {(item.location || item.content) && (
                 <div className="text-xs text-gray-600 flex flex-col gap-0.5 mt-0.5">
                    {item.location && <span className="font-medium text-gray-700">{item.location}</span>}
                    {item.content && <span className="truncate opacity-80">{item.content}</span>}
                 </div>
              )}
            </div>
          ))}
          {visualItems.length === 0 && (
            <div className="flex items-center justify-center h-full opacity-30">
              <span className="text-sm font-medium">등록된 인원이 없습니다.</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const mainContent = (
    <div className={`flex flex-col h-full bg-slate-50 transition-all ${isFullscreen ? 'p-8 gap-6' : 'p-6 gap-4'}`}>
      
      {/* Header */}
      <div className="flex flex-wrap xl:flex-nowrap items-end justify-between border-b-2 border-slate-800 pb-3 shrink-0 gap-4">
         <div className="flex items-center gap-3 shrink-0">
            <img src="/kh_rnd_new_logo.png" alt="KH R&D Center Logo" className="h-[clamp(2rem,3vw,3rem)] object-contain" />
            <div className="h-6 w-px bg-slate-300 mx-1 shrink-0"></div>
            
            <div className="flex items-center gap-2 bg-white px-2 py-1 border border-gray-200 rounded-lg shadow-sm">
                <button onClick={handlePrevDay} className="p-1 hover:bg-gray-100 rounded-md transition-colors text-gray-500"><ChevronLeft size={20} /></button>
                <div className="relative flex flex-col items-center justify-center">
                    <input 
                        type="date" 
                        value={inputVal}
                        onChange={handleDateChange}
                        onClick={(e) => {
                            try { e.target.showPicker(); } catch(err) {}
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        style={{ zIndex: 10 }}
                    />
                    <h2 className="text-[clamp(1.1rem,1.5vw,1.25rem)] font-bold text-slate-700 whitespace-nowrap leading-none px-2">{displayStr}</h2>
                </div>
                <button onClick={handleNextDay} className="p-1 hover:bg-gray-100 rounded-md transition-colors text-gray-500"><ChevronRight size={20} /></button>
                <div className="w-px h-4 bg-gray-200 mx-1"></div>
                <button onClick={() => setSelectedDate(new Date())} className="px-2 py-1 text-[11px] font-bold bg-gray-100 text-gray-600 hover:bg-gray-200 rounded-md transition-colors whitespace-nowrap">
                    오늘
                </button>
            </div>
         </div>
         
         <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-4">
               {/* Controls */}
               <div className="flex items-center gap-2 mx-2">
                  <button onClick={() => setRefreshTrigger(p=>p+1)} className="p-1.5 text-slate-400 hover:text-primary transition-colors bg-white rounded-md shadow-sm border border-slate-100" title="새로고침">
                     <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                  </button>
                  <button onClick={toggleFullscreen} className="p-1.5 text-slate-400 hover:text-primary transition-colors bg-white rounded-md shadow-sm border border-slate-100" title="전체화면">
                     {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </button>
                  {isModal && !isFullscreen && (
                     <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-red-500 transition-colors bg-white rounded-md shadow-sm border border-slate-100 ml-1">
                        <X size={16} />
                     </button>
                  )}
               </div>
               
               {/* Objectives Table */}
               <table className="text-center font-bold border-2 border-slate-800 bg-white text-xs">
                  <tbody>
                     <tr>
                        <td rowSpan="2" className="border-r-2 border-slate-800 bg-[#cdd4e6] italic w-24 text-sm align-middle text-slate-900">Kunhwa</td>
                        <td className="border-b-2 border-r-2 border-slate-800 bg-[#cdd4e6] w-24 py-1 text-slate-800">수주목표</td>
                        <td className="border-b-2 border-slate-800 bg-[#cdd4e6] w-24 py-1 text-slate-800">수금목표</td>
                     </tr>
                     <tr>
                        <td 
                           className="border-r-2 border-slate-800 py-1 text-sm bg-white text-slate-900 cursor-text hover:bg-slate-50 focus:outline-none focus:ring-1 focus:ring-primary focus:z-10 focus:bg-white transition-colors relative"
                           title="클릭하여 목표 수정"
                           contentEditable
                           suppressContentEditableWarning
                           onBlur={(e) => {
                              const val = e.currentTarget.textContent;
                              setOrderTarget(val);
                              localStorage.setItem('kh_order_target', val);
                           }}
                        >{orderTarget}</td>
                        <td 
                           className="py-1 text-sm bg-white text-slate-900 cursor-text hover:bg-slate-50 focus:outline-none focus:ring-1 focus:ring-primary focus:z-10 focus:bg-white transition-colors relative"
                           title="클릭하여 목표 수정"
                           contentEditable
                           suppressContentEditableWarning
                           onBlur={(e) => {
                              const val = e.currentTarget.textContent;
                              setCollectionTarget(val);
                              localStorage.setItem('kh_collection_target', val);
                           }}
                        >{collectionTarget}</td>
                     </tr>
                  </tbody>
               </table>
            </div>
            
            {/* Total / Present Users Summary */}
            <div className="text-slate-900 font-extrabold flex items-center gap-2 text-lg pr-1">
               <span>총인원 : {totalUsersCount}명</span>
               <span className="text-slate-400 px-1">/</span>
               <span>현인원 : {presentUsersNum}명</span>
            </div>
         </div>
      </div>

      {/* Grid */}
      <div className="flex-1 min-h-0">
          <div className="grid grid-cols-4 gap-4 h-full">
             {/* Left Column - 외근/출장 */}
             <div className="col-span-1 h-full">
                {renderSection('외근/출장', categorized['외근/출장'], 'border-blue-300', 'text-blue-700')}
             </div>
             
             {/* Second Column - 공가/교육 */}
             <div className="col-span-1 h-full">
                {renderSection('공가/교육', categorized['공가/교육'], 'border-emerald-300', 'text-emerald-700')}
             </div>
             
             {/* Third Column - 휴가 / 반차 */}
             <div className="col-span-1 h-full flex flex-col gap-4">
                <div className="flex-1 min-h-0">
                   {renderSection('휴가', categorized['휴가'], 'border-fuchsia-300', 'text-fuchsia-700')}
                </div>
                <div className="flex-1 min-h-0">
                   {renderSection('반차', categorized['반차'], 'border-amber-300', 'text-amber-700')}
                </div>
             </div>
             
             {/* Fourth Column - 합사 / 외출 */}
             <div className="col-span-1 h-full flex flex-col gap-4">
                <div className="flex-1 min-h-0">
                   {renderSection('합사', categorized['합사'], 'border-red-300', 'text-red-700')}
                </div>
                <div className="flex-1 min-h-0">
                   {renderSection('외출', categorized['외출'], 'border-purple-300', 'text-purple-700')}
                </div>
             </div>
          </div>
      </div>

      {/* 기존 일정 수정 모달 */}
      {editingTask && (
        <TaskFormModal
          team="주간일정"
          task={editingTask}
          onClose={() => setEditingTask(null)}
          onSave={handleSaveEdit}
          onDelete={handleDeleteRequest}
          currentWeek={getISOWeekString(new Date())}
          currentUser={currentUser}
          isFromTimesheet={true}
        />
      )}

      {/* 신규 일정 추가 모달 */}
      {addingCategory && CATEGORY_DEFAULTS[addingCategory] && (
        <TaskFormModal
          team="주간일정"
          task={{
            ...CATEGORY_DEFAULTS[addingCategory],
            start_date: format(new Date(), 'yyyy-MM-dd'),
            end_date: format(new Date(), 'yyyy-MM-dd'),
          }}
          onClose={() => setAddingCategory(null)}
          onSave={handleSaveNew}
          currentWeek={getISOWeekString(new Date())}
          currentUser={currentUser}
          isFromTimesheet={true}
        />
      )}

      {/* 삭제 확인 모달 */}
      {taskToDelete && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm mx-4 animate-in zoom-in-95 duration-150">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center">
                <span className="text-red-500 text-2xl">🗑️</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900">일정 삭제</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                <span className="font-semibold text-gray-700">
                  {taskToDelete.assignees || taskToDelete.name}
                </span>
                {' '}님의 일정을 삭제하시겠습니까?<br />
                <span className="text-xs text-gray-400">이 작업은 되돌릴 수 없습니다.</span>
              </p>
              <div className="flex gap-3 w-full mt-1">
                <button
                  onClick={() => setTaskToDelete(null)}
                  className="flex-1 py-2.5 px-4 rounded-xl font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors text-sm"
                >
                  취소
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="flex-1 py-2.5 px-4 rounded-xl font-bold text-white bg-red-500 hover:bg-red-600 transition-colors shadow-md shadow-red-200 text-sm"
                >
                  삭제하기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div ref={boardRef} className={`fixed inset-0 z-[150] flex items-center justify-center ${isFullscreen ? 'bg-slate-50' : 'bg-black/60 backdrop-blur-sm p-4'} animate-in fade-in duration-200`}>
        <div className={`${isFullscreen ? 'w-full h-full' : 'w-[95vw] h-[90vh] bg-white rounded-3xl shadow-2xl overflow-hidden shadow-black/20 ring-1 ring-white/20'}`}>
           {mainContent}
        </div>
      </div>
    );
  }

  return (
    <div ref={boardRef} className={isFullscreen ? "fixed inset-0 z-[200] bg-slate-50 w-full h-full" : "h-full w-full"}>
       {mainContent}
    </div>
  );
};

export default StatusBoard;
