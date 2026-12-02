import React, { useState, useEffect, useCallback, useRef } from 'react';
import { BellRing, CalendarCheck, ChevronDown, UserMinus, Plus, Pencil, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { isMemberActiveOnDate } from '../../utils/userDates';

// R&D센터 + 기술연구소는 함께 표시
// keys: DB에 저장된 실제 department 값 (공백 없음 기준, 공백 있는 값도 normalize 후 매칭)
const GROUPED_TEAMS = [
  { label: 'R&D센터, 기술연구소', keys: ['R&D센터', '기술연구소'] },
  { label: '스마트 기술 개발팀', keys: ['스마트기술개발팀', '스마트 기술 개발팀'] },
  { label: '디지털 기술 연구팀', keys: ['디지털기술연구팀', '디지털 기술 연구팀'] },
  { label: '인프라 BIM팀', keys: ['인프라BIM팀', '인프라 BIM팀'] },
  { label: 'AI 응용팀', keys: ['AI응용팀', 'AI 응용팀'] },
];

// 공백을 제거하여 부서명을 정규화 (DB값과 표시값 모두 허용)
const normalizeKey = (str) => (str || '').replace(/\s+/g, '');

const ATTENDANCE_STORAGE_KEY = (week) => `kh_attendance_${week}`;
const MEETING_DATE_STORAGE_KEY = (week) => `kh_meeting_date_${week}`;

// ── 메인 패널 ────────────────────────────────────────────────────
const MeetingOverviewPanel = ({ 
  currentWeek, currentUser, isAdmin, onAddNotice, onEditNotice, onDeleteNotice, refreshTrigger, 
  hideNoticeActions = false, // Full screen hides notices but allows overview edits
  hideOverviewActions = false,
  isFullscreenMode = false
}) => {
  const [users, setUsers] = useState([]);
  const [noticeTasks, setNoticeTasks] = useState([]);
  const [noticeLoading, setNoticeLoading] = useState(true);
  const [absentees, setAbsentees] = useState(new Set());
  const [meetingDateStr, setMeetingDateStr] = useState('');
  const [activeTab, setActiveTab] = useState('기본정보');

  const [isInitialized, setIsInitialized] = useState(false);

  // 1. 기초 데이터 로드 (인원, 공지사항)
  const fetchData = useCallback(async () => {
    try {
      setNoticeLoading(true);
      const [uRes, nRes] = await Promise.all([
        fetch('/api/users'),
        fetch(`/api/weekly-tasks?week=${currentWeek}&team=${encodeURIComponent('공지사항')}&strict=true`)
      ]);
      const uData = await uRes.json();
      const nData = await nRes.json();

      setUsers(Array.isArray(uData) ? uData : []);
      setNoticeTasks(Array.isArray(nData) ? nData : []);
    } catch (e) {
      console.error(e);
    } finally {
      setNoticeLoading(false);
    }
  }, [currentWeek]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshTrigger]);

  const getDefaultMeetingDate = (weekStr) => {
    if (!weekStr) return '';
    const [y, m, day] = weekStr.split('-').map(Number);
    const d = new Date(y, m - 1, day + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // 2. 서버 설정 로드 (참석자, 회의일시) — 빠른 주차 전환 시 이전 응답 덮어쓰기 방지
  useEffect(() => {
    let cancelled = false;
    const defaultDate = getDefaultMeetingDate(currentWeek);

    const loadOverview = async () => {
      setIsInitialized(false);
      setAbsentees(new Set());
      setMeetingDateStr(defaultDate);
      
      try {
        const res = await fetch(`/api/meeting-overview?week=${currentWeek}`);
        const data = await res.json();
        if (cancelled) return;
        
        if (data.absentees) {
          setAbsentees(new Set(data.absentees));
        } else {
          setAbsentees(new Set());
        }
        
        if (data.meeting_date) {
          setMeetingDateStr(data.meeting_date);
        } else {
          setMeetingDateStr(defaultDate);
        }
      } catch (e) {
        if (cancelled) return;
        console.error(e);
        setMeetingDateStr(defaultDate);
      } finally {
        if (!cancelled) setIsInitialized(true);
      }
    };

    loadOverview();
    return () => { cancelled = true; };
  }, [currentWeek]);

  // 3. 서버 저장 핸들러
  const saveToBackend = async (newAbs, newDate) => {
    try {
      await fetch('/api/meeting-overview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          week: currentWeek,
          absentees: Array.from(newAbs),
          meeting_date: newDate
        })
      });
    } catch (e) {
      console.error('Failed to save overview:', e);
    }
  };

  const handleRemove = (name) => {
    if (!isInitialized) return;
    const newSet = new Set(absentees);
    newSet.add(name);
    setAbsentees(newSet);
    saveToBackend(newSet, meetingDateStr);
  };

  const handleAdd = (name) => {
    if (!isInitialized) return;
    const newSet = new Set(absentees);
    newSet.delete(name);
    setAbsentees(newSet);
    saveToBackend(newSet, meetingDateStr);
  };

  const handleDateChange = (e) => {
    if (!isInitialized) return;
    const val = e.target.value;
    if (!val) return;
    setMeetingDateStr(val);
    saveToBackend(absentees, val);
  };

  // 4. 데이터 가공 (공백 정규화로 DB 저장값과 표시값 모두 매칭 + 입사/합류일 기준 필터링)
  const referenceDate = meetingDateStr || getDefaultMeetingDate(currentWeek);

  const teamRows = GROUPED_TEAMS.map(group => {
    const normalizedKeys = group.keys.map(normalizeKey);
    const members = users.filter(u => {
      const userDept = normalizeKey(u.department || u.team || '');
      return normalizedKeys.includes(userDept) && isMemberActiveOnDate(u, referenceDate);
    });
    const attending = members.filter(u => !absentees.has(u.name));
    return { ...group, members, attending };
  });

  const totalAttending = teamRows.reduce((sum, r) => sum + r.attending.length, 0);

  return (
    <div className="flex flex-col gap-6 animate-in fade-in duration-300">
      
      {/* ─── Tabs ─── */}
      <div className="flex bg-gray-200/60 p-1.5 rounded-xl gap-2 w-max">
        {['기본정보', '공지사항'].map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-8 py-2.5 rounded-lg text-base font-bold transition-all ${
              activeTab === tab ? 'bg-white text-kh-green shadow-sm' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ─── Basic Info Section ── */}
      {activeTab === '기본정보' && (
      <section className="bg-white rounded-2xl shadow-sm border border-gray-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
            <CalendarCheck size={18} className="text-primary" />
            기본 정보
          </h2>
          <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">Meeting Overview</div>
        </div>
        
        <div className="p-0">
          <table className="w-full border-collapse overview-table">
            <tbody>
              {/* 회의 일시 */}
              <tr className="border-b border-gray-100">
                <td className="px-6 py-4 bg-white w-24 whitespace-nowrap font-bold text-gray-500 text-sm border-r border-gray-100 text-center align-middle">회의일시</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-4">
                    {isFullscreenMode ? (
                      <span className="text-xl font-black text-gray-900 tracking-tight">
                        {meetingDateStr}
                      </span>
                    ) : (
                      <input
                        type="date"
                        value={meetingDateStr}
                        onChange={handleDateChange}
                        className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                      />
                    )}
                    <div className="h-4 w-px bg-gray-200"></div>
                    <span className="text-xl font-black text-gray-900 whitespace-nowrap inline-flex items-center min-w-[4rem] justify-end">
                      {totalAttending}
                      <span className="ml-1 text-lg font-bold">인</span>
                    </span>
                  </div>
                </td>
              </tr>
              {/* 참석 인원 */}
              <tr>
                <td className="px-6 py-8 bg-white w-24 whitespace-nowrap font-bold text-gray-500 text-sm border-r border-gray-100 text-center align-middle">참석인원</td>
                <td className="px-0 py-0">
                  <table className="w-full text-sm overview-nested-table">
                    <tbody className="divide-y divide-gray-100">
                      {teamRows.map((row) => (
                        <tr key={row.label} className="hover:bg-gray-50/30 transition-colors">
                          <td className="px-6 py-3 w-48 whitespace-nowrap text-gray-400 font-bold text-xs uppercase tracking-tight">{row.label}</td>
                          <td className="px-6 py-3 w-16 text-center font-black text-gray-900 whitespace-nowrap overflow-hidden">
                            <span className="inline-block min-w-[2rem] text-right mr-1">{row.attending.length}</span>인
                          </td>
                          <td className="px-6 py-3">
                            <InlineAttendanceCell
                              row={row}
                              onRemove={handleRemove}
                              onAdd={handleAdd}
                              disabled={hideOverviewActions}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      )}

      {/* ─── Notice Section ── */}
      {activeTab === '공지사항' && (
      <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
            <BellRing size={18} className="text-orange-500" />
            공지사항
          </h2>
          {!hideNoticeActions && (
            <button
              onClick={onAddNotice}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-kh-green/10 text-kh-green rounded-lg hover:bg-kh-green/20 transition-all text-xs font-bold"
            >
              <Plus size={14} />
              추가
            </button>
          )}
        </div>

        <div className="min-h-[100px]">
          {noticeLoading ? (
            <div className="p-8 text-center text-sm text-gray-400 animate-pulse">공지사항 로딩 중...</div>
          ) : noticeTasks.length === 0 ? (
            <div className="p-12 text-center text-sm text-gray-400 italic">
              이번 주 등록된 공지사항이 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {noticeTasks.map((notice, idx) => (
                <div key={notice.id} className="group relative flex items-start gap-4 px-6 py-5 hover:bg-gray-50/60 transition-colors">
                  <span className="min-w-[24px] h-6 w-6 rounded-full bg-orange-100 text-orange-600 text-xs font-black flex items-center justify-center flex-none mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="flex-1 pr-16 min-w-0">
                    <p className="text-gray-900 font-medium leading-relaxed whitespace-pre-wrap">{notice.content}</p>
                    {(notice.start_date || notice.end_date) && (
                      <p className="text-xs text-orange-500 mt-1 font-bold">
                        {notice.start_date?.slice(5)}
                        {notice.end_date && notice.start_date !== notice.end_date
                          ? ` ~ ${notice.end_date.slice(5)}`
                          : ''}
                      </p>
                    )}
                  </div>
                  {/* Hover Actions */}
                  {!hideNoticeActions && (
                    <div className="absolute right-6 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-white/80 p-1 rounded-lg border border-gray-100 shadow-sm backdrop-blur-sm">
                      <button onClick={() => onEditNotice(notice)} className="p-1.5 text-gray-400 hover:text-primary transition-colors" title="수정"><Pencil size={15} /></button>
                      <button onClick={() => onDeleteNotice(notice)} className="p-1.5 text-gray-400 hover:text-red-500 transition-colors" title="삭제"><Trash2 size={15} /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      )}
    </div>
  );
};

// ── 인라인 참석 셀 (드롭다운 상태 독립) ─────────────────────────
const InlineAttendanceCell = ({ row, onRemove, onAdd, disabled }) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handle = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setDropdownOpen(false);
    };
    if (dropdownOpen) document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [dropdownOpen]);

  const absent = row.members.filter(u => !row.attending.find(a => a.name === u.name));

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5 flex-1">
        {row.attending.map(u => (
          <button
            key={u.name}
            onClick={() => !disabled && onRemove(u.name)}
            disabled={disabled}
            title="클릭하여 불참 처리"
            className="group relative flex items-center justify-center px-3 py-1 rounded-md text-xs font-semibold
              bg-white text-gray-800 border border-gray-300
              hover:bg-red-50 hover:border-red-300 hover:text-red-600
              transition-all duration-150 overflow-hidden"
          >
            <span className="transition-transform duration-150 group-hover:-translate-x-1.5">{u.name}</span>
            <UserMinus size={10} className="absolute right-1.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 text-red-400 transition-all duration-150" />
          </button>
        ))}
        {row.members.length === 0 && (
          <span className="text-gray-400 text-xs italic">등록된 인원 없음</span>
        )}
      </div>

      {absent.length > 0 && (
        <div className="relative flex-none" ref={ref}>
          {!disabled && (
            <button
              onClick={() => setDropdownOpen(v => !v)}
            title="불참 인원 다시 추가"
            className={`flex items-center justify-center w-7 h-7 rounded-md border transition-all duration-150
              ${dropdownOpen
                ? 'bg-primary text-white border-primary'
                : 'bg-gray-100 text-gray-400 border-gray-200 hover:bg-gray-200 hover:text-gray-600'
              }`}
          >
            <ChevronDown size={13} className={`transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
          </button>
          )}

          {dropdownOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 bg-white border border-gray-200 rounded-xl shadow-xl min-w-[160px] py-1.5">
              <p className="text-[10px] text-gray-400 font-semibold px-3 pt-1.5 pb-1 uppercase tracking-wide">
                불참 인원 — 클릭하여 추가
              </p>
              {absent.map(u => (
                <button
                  key={u.name}
                  onClick={() => { onAdd(u.name); setDropdownOpen(false); }}
                  className="w-full text-left px-3 py-1.5 text-sm text-gray-600
                    hover:bg-primary/5 hover:text-primary transition-colors font-medium"
                >
                  {u.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MeetingOverviewPanel;
