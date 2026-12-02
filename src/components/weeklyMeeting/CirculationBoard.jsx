import React, { useState, useEffect, useRef } from 'react';
import { Edit2, Save, Plus, Trash2, Calendar as CalIcon, CheckCircle2, Circle, Settings2, Printer } from 'lucide-react';
import { format, addDays, startOfMonth, getDaysInMonth } from 'date-fns';
import { useReactToPrint } from 'react-to-print';
import { isHiddenMember } from '../../utils/userDates';

const TEAMS = ['R&D센터, 기술연구소', '스마트 기술 개발팀', '디지털 기술 연구팀', '인프라 BIM팀', 'AI 응용팀'];
const DEFAULT_USERS = [
  { team: 'R&D센터, 기술연구소', name: '김영근', rank: '부사장' },
  { team: 'R&D센터, 기술연구소', name: '최형태', rank: '이사' },
  { team: '스마트 기술 개발팀', name: '김진희', rank: '부장' },
  { team: '스마트 기술 개발팀', name: '김경훈', rank: '과장' },
  { team: '스마트 기술 개발팀', name: '이용주', rank: '대리' },
  { team: '스마트 기술 개발팀', name: '강수민', rank: '대리' },
  { team: '스마트 기술 개발팀', name: '이정선', rank: '대리' },
  { team: '스마트 기술 개발팀', name: '김하빈', rank: '사원' },
  { team: '스마트 기술 개발팀', name: '노유빈', rank: '사원' },
  { team: '디지털 기술 연구팀', name: '이충재', rank: '이사대우' },
  { team: '디지털 기술 연구팀', name: '박도해', rank: '차장' },
  { team: '인프라 BIM팀', name: '이동근', rank: '이사대우' },
  { team: '인프라 BIM팀', name: '김기윤', rank: '부장' },
  { team: '인프라 BIM팀', name: '나기태', rank: '부장' },
  { team: '인프라 BIM팀', name: '임규민', rank: '과장' },
  { team: '인프라 BIM팀', name: '강병운', rank: '대리' },
  { team: 'AI 응용팀', name: '김동욱', rank: '이사대우' },
  { team: 'AI 응용팀', name: '장민욱', rank: '차장' },
  { team: 'AI 응용팀', name: '한형서', rank: '사원' },
];

const mapDepartmentToTeam = (dept) => {
  const norm = (dept || '').replace(/\s+/g, '');
  if (norm === 'R&D센터' || norm === '기술연구소') return 'R&D센터, 기술연구소';
  if (norm.includes('스마트')) return '스마트 기술 개발팀';
  if (norm.includes('디지털')) return '디지털 기술 연구팀';
  if (norm.includes('인프라') || norm.includes('BIM')) return '인프라 BIM팀';
  if (norm.includes('AI') || norm.includes('응용')) return 'AI 응용팀';
  return dept || '';
};

const syncSurveyDataWithUsers = (liveUsers, existingData = []) => {
  const existingByName = new Map();
  (Array.isArray(existingData) ? existingData : []).forEach((row) => {
    if (row && row.name && !isHiddenMember(row.name)) {
      existingByName.set(row.name.trim(), row);
    }
  });

  return liveUsers.map((u) => {
    const existing = existingByName.get(u.name.trim());
    return {
      id: u.id || u.name,
      team: u.team,
      name: u.name,
      rank: u.rank || existing?.rank || '',
      status: existing ? !!existing.status : false,
      note: existing?.note || '',
    };
  });
};

const syncCustomDataWithUsers = (liveUsers, existingData = [], columns = []) => {
  const existingByName = new Map();
  (Array.isArray(existingData) ? existingData : []).forEach((row) => {
    if (row && row.name && !isHiddenMember(row.name)) {
      existingByName.set(row.name.trim(), row);
    }
  });

  return liveUsers.map((u) => {
    const existing = existingByName.get(u.name.trim());
    const values = {};
    (columns || []).forEach((col) => {
      values[col] = existing?.values?.[col] || '';
    });
    if (existing?.values) {
      Object.keys(existing.values).forEach((k) => {
        if (!(k in values)) values[k] = existing.values[k];
      });
    }
    return {
      id: u.id || u.name,
      team: u.team,
      name: u.name,
      rank: u.rank || existing?.rank || '',
      values,
    };
  });
};

const CirculationBoard = ({ currentWeek, currentUser, isFullscreenMode }) => {
  // ─── 로컬 스토리지 키 정의 ───
  const SURVEY_INFO_KEY = 'kh_circulation_survey_info_v1';
  const SURVEY_DATA_KEY = 'kh_circulation_survey_data_v1';
  const CUSTOM_FORM_KEY = 'kh_circulation_custom_form_v1';
  const CUSTOM_DATA_KEY = 'kh_circulation_custom_data_v1';

  const [memberList, setMemberList] = useState(DEFAULT_USERS);

  // ─── 1. 교육/설문 취합 State ───
  const [surveyInfo, setSurveyInfo] = useState(() => {
    const saved = localStorage.getItem(SURVEY_INFO_KEY);
    if (saved) { try { return JSON.parse(saved); } catch (e) {} }
    return {
      title: '2026년 상반기 산업보안교육 참석/이수 조사',
      deadline: '2026-05-31',
      statusColName: '이수여부',
      trueLabel: '이수',
      falseLabel: '미이수',
      isEditing: false
    };
  });
  
  const [surveyData, setSurveyData] = useState(() => {
    const saved = localStorage.getItem(SURVEY_DATA_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return syncSurveyDataWithUsers(DEFAULT_USERS, parsed);
      } catch (e) {}
    }
    return syncSurveyDataWithUsers(DEFAULT_USERS, []);
  });

  // ─── 2. 자산/IP 등 자유 폼 State ───
  const [customForm, setCustomForm] = useState(() => {
    const saved = localStorage.getItem(CUSTOM_FORM_KEY);
    if (saved) { try { return JSON.parse(saved); } catch (e) {} }
    return {
      title: '휴대전화 및 노트북/아이패드 IP 주소 등록',
      columns: ['휴대전화', '노트북/아이패드 IP', '비고'],
      isEditingConfig: false
    };
  });

  const [customData, setCustomData] = useState(() => {
    const saved = localStorage.getItem(CUSTOM_DATA_KEY);
    const defaultCols = ['휴대전화', '노트북/아이패드 IP', '비고'];
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return syncCustomDataWithUsers(DEFAULT_USERS, parsed, defaultCols);
      } catch (e) {}
    }
    return syncCustomDataWithUsers(DEFAULT_USERS, [], defaultCols);
  });

  // ─── 3. 하계 휴가 달력 State ───
  const currentYear = new Date().getFullYear();
  const VACATIONS_STORAGE_KEY = `kh_summer_vacations_${currentYear}`;
  const [vacations, setVacations] = useState(() => {
    const saved = localStorage.getItem(VACATIONS_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter(v => !isHiddenMember(v.name));
      } catch (e) {}
    }
    return [];
  });

  const printRef = useRef(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `${currentYear}년_하계휴가일정`,
  });

  // ─── 백엔드 동기화 로직 (/api/users + /api/circulation) ───
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/users').then(r => r.json()).catch(() => []),
      fetch('/api/circulation').then(r => r.json()).catch(() => ({}))
    ])
      .then(([rawUsers, data]) => {
        // 1. users.json 기반 동적 인원 목록 구성 (영구 숨김 인원 제외)
        const liveUsers = Array.isArray(rawUsers) && rawUsers.length > 0
          ? rawUsers
              .filter(u => u && u.name && !isHiddenMember(u))
              .map(u => ({
                id: u.id || u.name,
                team: mapDepartmentToTeam(u.department || u.team),
                name: u.name.trim(),
                rank: u.rank || ''
              }))
              .filter(u => TEAMS.includes(u.team))
          : DEFAULT_USERS;

        setMemberList(liveUsers);

        const activeForm = data?.customForm || customForm;
        if (data?.surveyInfo) {
          setSurveyInfo(data.surveyInfo);
          localStorage.setItem(SURVEY_INFO_KEY, JSON.stringify(data.surveyInfo));
        }
        if (data?.customForm) {
          setCustomForm(data.customForm);
          localStorage.setItem(CUSTOM_FORM_KEY, JSON.stringify(data.customForm));
        }

        // 2. 기존 저장 데이터 보존 + 신규/변경 인원 자동 동기화 + 숨김 인원 제거
        const syncedSurvey = syncSurveyDataWithUsers(liveUsers, data?.surveyData || surveyData);
        setSurveyData(syncedSurvey);
        localStorage.setItem(SURVEY_DATA_KEY, JSON.stringify(syncedSurvey));

        const syncedCustom = syncCustomDataWithUsers(liveUsers, data?.customData || customData, activeForm.columns || []);
        setCustomData(syncedCustom);
        localStorage.setItem(CUSTOM_DATA_KEY, JSON.stringify(syncedCustom));

        if (Array.isArray(data?.vacations)) {
          const cleanVacations = data.vacations.filter(v => !isHiddenMember(v.name));
          setVacations(cleanVacations);
          localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(cleanVacations));
        }

        setIsInitialized(true);
      })
      .catch(err => {
        console.error('Failed to load circulation data:', err);
        setIsInitialized(true);
      });
  }, []);

  const saveToBackend = (updates) => {
    if (!isInitialized) return;

    fetch('/api/circulation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    }).catch(err => console.error('Failed to save circulation data:', err));
  };

  const updateVacations = (nextVacations) => {
    setVacations(nextVacations);
    localStorage.setItem(VACATIONS_STORAGE_KEY, JSON.stringify(nextVacations));
    saveToBackend({ vacations: nextVacations });
  };

  const handleVacationClick = (userName, dateStr) => {
    const existingIdx = vacations.findIndex(v => v.name === userName && v.date === dateStr);
    let nextVacations = [...vacations];
    if (existingIdx === -1) {
      nextVacations.push({ name: userName, date: dateStr, type: '연차' });
    } else {
      const currentType = vacations[existingIdx].type;
      if (currentType === '연차') {
        nextVacations[existingIdx] = { ...nextVacations[existingIdx], type: '오전반차' };
      } else if (currentType === '오전반차') {
        nextVacations[existingIdx] = { ...nextVacations[existingIdx], type: '오후반차' };
      } else {
        nextVacations.splice(existingIdx, 1);
      }
    }
    updateVacations(nextVacations);
  };

  const updateSurveyInfo = (newInfo) => {
    setSurveyInfo(newInfo);
    localStorage.setItem(SURVEY_INFO_KEY, JSON.stringify(newInfo));
    saveToBackend({ surveyInfo: newInfo });
  };

  const updateCustomForm = (newForm) => {
    setCustomForm(newForm);
    localStorage.setItem(CUSTOM_FORM_KEY, JSON.stringify(newForm));
    saveToBackend({ customForm: newForm });
  };

  const handleRenameColumn = (idx, oldName) => {
    const newName = prompt("수정할 컬럼 이름을 입력하세요:", oldName);
    if (!newName || newName.trim() === '' || newName === oldName) return;
    
    // 1. Update columns in customForm
    const nextColumns = [...customForm.columns];
    nextColumns[idx] = newName.trim();
    const nextForm = { ...customForm, columns: nextColumns };
    
    // 2. Update customData values keys to preserve data
    const nextData = customData.map(item => {
      const nextValues = { ...item.values };
      if (oldName in nextValues) {
        nextValues[newName.trim()] = nextValues[oldName];
        delete nextValues[oldName];
      }
      return { ...item, values: nextValues };
    });
    
    setCustomForm(nextForm);
    localStorage.setItem(CUSTOM_FORM_KEY, JSON.stringify(nextForm));
    
    setCustomData(nextData);
    localStorage.setItem(CUSTOM_DATA_KEY, JSON.stringify(nextData));
    
    saveToBackend({ customForm: nextForm, customData: nextData });
  };

  const handleSurveyToggle = (id) => {
    const next = surveyData.map(item => item.id === id ? { ...item, status: !item.status } : item);
    setSurveyData(next);
    localStorage.setItem(SURVEY_DATA_KEY, JSON.stringify(next));
    saveToBackend({ surveyData: next });
  };
  
  const handleSurveyNoteChange = (id, val) => {
    const next = surveyData.map(item => item.id === id ? { ...item, note: val } : item);
    setSurveyData(next);
    localStorage.setItem(SURVEY_DATA_KEY, JSON.stringify(next));
    saveToBackend({ surveyData: next });
  };

  const handleCustomDataChange = (id, col, val) => {
    const next = customData.map(item => {
      if (item.id === id) {
        return { ...item, values: { ...item.values, [col]: val } };
      }
      return item;
    });
    setCustomData(next);
    localStorage.setItem(CUSTOM_DATA_KEY, JSON.stringify(next));
    saveToBackend({ customData: next });
  };

  const completedCount = surveyData.filter(d => d.status).length;
  const totalCount = surveyData.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const generateDaysForMonth = (month) => {
    const start = new Date(currentYear, month - 1, 1);
    const daysInMonth = getDaysInMonth(start);
    const days = [];
    for (let i = 0; i < daysInMonth; i++) {
      const d = addDays(start, i);
      days.push({
        dateStr: format(d, 'yyyy-MM-dd'),
        dayNum: format(d, 'd'),
        dayOfWeek: format(d, 'E'),
        isWeekend: d.getDay() === 0 || d.getDay() === 6
      });
    }
    return days;
  };

  const julyDays = generateDaysForMonth(7);
  const augustDays = generateDaysForMonth(8);
  const allSummerDays = [...julyDays, ...augustDays];

  const TABS = ['교육/설문 취합', '기타 조사', '하계 휴가 일정'];
  const [activeTab, setActiveTab] = useState(TABS[0]);

  const handleResetTab = () => {
    if (!window.confirm(`현재 선택된 '${activeTab}'의 내용을 모두 초기화하시겠습니까?\n(입력된 정보가 모두 삭제되며 이 작업은 되돌릴 수 없습니다.)`)) return;

    if (activeTab === TABS[0]) {
      const resetSurveyInfo = { ...surveyInfo, title: '새 조사 제목', deadline: format(new Date(), 'yyyy-MM-dd') };
      const resetSurveyData = memberList.map((u) => ({ id: u.id || u.name, ...u, status: false, note: '' }));
      updateSurveyInfo(resetSurveyInfo);
      setSurveyData(resetSurveyData);
      localStorage.setItem(SURVEY_DATA_KEY, JSON.stringify(resetSurveyData));
      saveToBackend({ surveyData: resetSurveyData });
    } else if (activeTab === TABS[1]) {
      const resetCustomForm = { ...customForm, title: '새 기타 조사' };
      const resetCustomData = memberList.map((u) => {
        const resetValues = {};
        customForm.columns.forEach(col => resetValues[col] = '');
        return { id: u.id || u.name, ...u, values: resetValues };
      });
      updateCustomForm(resetCustomForm);
      setCustomData(resetCustomData);
      localStorage.setItem(CUSTOM_DATA_KEY, JSON.stringify(resetCustomData));
      saveToBackend({ customData: resetCustomData });
    } else if (activeTab === TABS[2]) {
      updateVacations([]);
    }
  };

  return (
    <div className={`flex flex-col gap-4 animate-in fade-in duration-300 h-full overflow-hidden pb-4 ${isFullscreenMode ? 'px-4' : ''}`}>
      
      <div className="flex justify-between items-end border-b border-gray-200">
        <div className="flex">
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-8 py-4 font-bold text-sm border-b-2 transition-all ${
                activeTab === tab ? 'border-kh-green text-kh-green bg-kh-green/5' : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        {!isFullscreenMode && (
          <button
            onClick={handleResetTab}
            className="mb-3 mr-4 flex items-center gap-2 px-3 py-1.5 border border-red-200 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 transition-colors text-xs font-bold shadow-sm"
          >
            <Trash2 size={14} />
            초기화
          </button>
        )}
      </div>

      {activeTab === TABS[0] && (
      <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="bg-slate-800 px-6 py-4 flex justify-between items-center text-white circulation-dark-header">
          <div className="flex items-center gap-4 flex-1">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <CheckCircle2 size={20} className="text-white" />
            </div>
            {surveyInfo.isEditing ? (
              <div className="flex-1 flex items-center gap-4">
                <input 
                  type="text" value={surveyInfo.title}
                  onChange={(e) => updateSurveyInfo({...surveyInfo, title: e.target.value})}
                  className="px-3 py-1.5 rounded bg-white/10 border border-white/30 text-white placeholder-white/50 w-full max-w-sm focus:outline-none focus:ring-2 focus:ring-kh-green font-bold text-lg"
                  placeholder="조사 제목 입력"
                />
                <input 
                  type="date" value={surveyInfo.deadline}
                  onChange={(e) => updateSurveyInfo({...surveyInfo, deadline: e.target.value})}
                  className="px-3 py-1.5 rounded bg-white/10 border border-white/30 text-white focus:outline-none"
                />
                <div className="flex items-center gap-2 bg-black/20 px-3 py-1.5 rounded border border-white/10">
                  <input 
                    type="text" value={surveyInfo.statusColName || '이수여부'}
                    onChange={(e) => updateSurveyInfo({...surveyInfo, statusColName: e.target.value})}
                    className="px-3 py-1 rounded bg-white/10 border border-white/30 text-white placeholder-white/50 w-24 focus:outline-none focus:ring-2 focus:ring-kh-green font-bold text-xs"
                    placeholder="상태 열 이름"
                  />
                  <div className="h-4 w-px bg-white/20 mx-1"></div>
                  <span className="text-xs text-white/70">O 값:</span>
                  <input 
                    type="text" value={surveyInfo.trueLabel || '이수'}
                    onChange={(e) => updateSurveyInfo({...surveyInfo, trueLabel: e.target.value})}
                    className="px-2 py-1 rounded bg-white/10 border border-white/30 text-white placeholder-white/50 w-16 focus:outline-none focus:ring-2 focus:ring-kh-green font-bold text-xs text-center"
                  />
                  <span className="text-xs text-white/70 ml-2">X 값:</span>
                  <input 
                    type="text" value={surveyInfo.falseLabel || '미이수'}
                    onChange={(e) => updateSurveyInfo({...surveyInfo, falseLabel: e.target.value})}
                    className="px-2 py-1 rounded bg-white/10 border border-white/30 text-white placeholder-white/50 w-16 focus:outline-none focus:ring-2 focus:ring-kh-green font-bold text-xs text-center"
                  />
                </div>
                <button onClick={() => updateSurveyInfo({...surveyInfo, isEditing: false})} className="px-3 py-1.5 bg-kh-green text-white rounded hover:bg-kh-green/80 font-bold text-sm">
                  저장
                </button>
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-bold !text-white">{surveyInfo.title}</h3>
                <p className="text-sm text-slate-300 mt-1 flex items-center gap-2">
                  <CalIcon size={14} /> 제출기한: <span className="font-bold text-kh-lime">{surveyInfo.deadline}</span>
                </p>
              </div>
            )}
          </div>
          {!surveyInfo.isEditing && (
            <button onClick={() => updateSurveyInfo({...surveyInfo, isEditing: true})} className="p-2 text-slate-300 hover:text-white transition-colors">
              <Edit2 size={18} />
            </button>
          )}
        </div>

        <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center gap-6">
          <div className="flex-1">
            <div className="flex justify-between text-sm font-bold text-gray-600 mb-1">
              <span>진행률</span>
              <span className="text-kh-green">{progressPercent}% ({completedCount}/{totalCount})</span>
            </div>
            <div className="h-2 w-full bg-gray-200 rounded-full overflow-hidden">
              <div className="h-full bg-kh-green transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
            </div>
          </div>
        </div>

        <div className="overflow-auto flex-1 min-h-0">
          <table className="w-full text-sm text-left circulation-table">
            <thead className="bg-gray-50/50 text-gray-500 font-bold border-b border-gray-200">
              <tr>
                <th className="px-8 py-3 w-28 text-center">성명</th>
                <th className="px-6 py-3 w-32 text-center">{surveyInfo.statusColName || '이수여부'}</th>
                <th className="px-6 py-3 min-w-[200px] text-center">비고 (사유 등)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {TEAMS.map(team => (
                <React.Fragment key={team}>
                  <tr className="bg-blue-50/50">
                    <td colSpan={3} className="px-6 py-2 font-black text-blue-800 text-xs tracking-tight border-b border-blue-100 text-left team-cell">{team}</td>
                  </tr>
                  {surveyData.filter(r => r.team === team).map((row) => (
                    <tr key={row.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="px-8 py-3 font-bold text-gray-800 whitespace-nowrap text-left name-cell">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-200 shrink-0"></div>
                          <span>{row.name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-center">
                        <button 
                          onClick={() => handleSurveyToggle(row.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold text-xs transition-colors ${
                            row.status ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                          }`}
                        >
                          {row.status ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                          {row.status ? (surveyInfo.trueLabel || '이수') : (surveyInfo.falseLabel || '미이수')}
                        </button>
                      </td>
                      <td className="px-6 py-3">
                        <input 
                          type="text" 
                          value={row.note} 
                          onChange={(e) => handleSurveyNoteChange(row.id, e.target.value)}
                          placeholder="입력..."
                          className="w-full bg-transparent border-none focus:ring-0 text-sm text-gray-700 placeholder-gray-300"
                        />
                      </td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {activeTab === TABS[1] && (
      <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="bg-slate-800 px-6 py-4 flex justify-between items-center text-white circulation-dark-header">
          {customForm.isEditingConfig ? (
            <div className="flex-1 flex items-center gap-4">
              <input 
                type="text" value={customForm.title}
                onChange={(e) => updateCustomForm({...customForm, title: e.target.value})}
                className="px-3 py-1.5 rounded border border-gray-300 font-bold w-1/2 text-gray-800"
              />
              <button onClick={() => updateCustomForm({...customForm, isEditingConfig: false})} className="px-3 py-1.5 bg-gray-800 text-white rounded text-sm font-bold">
                설정 완료
              </button>
            </div>
          ) : (
            <>
              <h3 className="text-xl font-bold !text-white flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
                  <Settings2 size={20} className="text-white" />
                </div>
                {customForm.title}
              </h3>
              <button onClick={() => updateCustomForm({...customForm, isEditingConfig: true})} className="p-2 text-slate-300 hover:text-white transition-colors">
                <Edit2 size={18} />
              </button>
            </>
          )}
        </div>

        {customForm.isEditingConfig && (
          <div className="px-6 py-3 bg-yellow-50 border-b border-yellow-100 flex items-center gap-4 flex-wrap">
            <span className="text-sm font-bold text-yellow-800">컬럼 관리:</span>
            {customForm.columns.map((col, idx) => (
              <div key={idx} className="flex items-center gap-2.5 bg-white px-2.5 py-1 rounded border border-yellow-200 text-sm text-gray-800 shadow-sm">
                <span>{col}</span>
                <div className="flex items-center gap-1 border-l border-gray-200 pl-1.5 ml-1">
                  <button 
                    onClick={() => handleRenameColumn(idx, col)}
                    className="text-blue-500 hover:text-blue-700 p-0.5"
                    title="이름 수정"
                  >
                    <Edit2 size={12} />
                  </button>
                  <button 
                    onClick={() => {
                      if (window.confirm(`'${col}' 컬럼과 해당 컬럼의 모든 입력 데이터를 삭제하시겠습니까?`)) {
                        updateCustomForm({...customForm, columns: customForm.columns.filter((_, i) => i !== idx)});
                      }
                    }}
                    className="text-red-400 hover:text-red-600 p-0.5"
                    title="삭제"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
            <button 
              onClick={() => {
                const newCol = prompt("새 컬럼 이름");
                if (newCol && newCol.trim() !== '') updateCustomForm({...customForm, columns: [...customForm.columns, newCol.trim()]});
              }}
              className="text-sm text-blue-600 font-bold flex items-center gap-1 ml-2"><Plus size={14}/> 추가</button>
          </div>
        )}

        <div className="overflow-auto flex-1 min-h-0">
          <table className="w-full text-sm text-left circulation-table">
            <thead className="bg-white text-gray-500 font-bold border-b border-gray-200">
              <tr>
                <th className="px-8 py-3 w-28 text-center">성명</th>
                {customForm.columns.map(col => (
                  <th key={col} className="px-6 py-3 min-w-[150px] border-l border-gray-100 text-center">{col}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {TEAMS.map(team => (
                <React.Fragment key={team}>
                  <tr className="bg-blue-50/50">
                    <td colSpan={customForm.columns.length + 1} className="px-6 py-2 font-black text-blue-800 text-xs tracking-tight border-b border-blue-100 text-left team-cell">{team}</td>
                  </tr>
                  {customData.filter(r => r.team === team).map(row => (
                    <tr key={row.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-8 py-3 font-bold text-gray-800 whitespace-nowrap text-left name-cell">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-200 shrink-0"></div>
                          <span>{row.name}</span>
                        </div>
                      </td>
                      {customForm.columns.map(col => (
                        <td key={col} className="p-0 border-l border-gray-100">
                          <input 
                            type="text"
                            value={row.values[col] || ''}
                            onChange={(e) => handleCustomDataChange(row.id, col, e.target.value)}
                            className="w-full h-full min-h-[40px] px-6 py-3 bg-transparent border-none focus:ring-2 focus:ring-inset focus:ring-blue-500 text-gray-700"
                            placeholder="입력..."
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {activeTab === TABS[2] && (
      <section ref={printRef} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden print-section flex flex-col flex-1 min-h-0">
        <div className="bg-slate-800 px-6 py-4 flex justify-between items-center text-white circulation-dark-header">
          <h3 className="text-xl font-bold !text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center">
              <CalIcon size={20} className="text-white" />
            </div>
            {currentYear}년 임직원 하계 휴가 일정
          </h3>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs font-bold text-slate-300">
              <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-blue-400"></div>연차</div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 relative bg-white/10 rounded overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 bottom-1/2 bg-orange-400"></div>
                </div>
                오전반차
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 relative bg-white/10 rounded overflow-hidden">
                  <div className="absolute top-1/2 left-0 right-0 bottom-0 bg-orange-400"></div>
                </div>
                오후반차
              </div>
              {!isFullscreenMode && (
                <>
                  <div className="h-4 w-px bg-slate-600 mx-1"></div>
                  <div className="text-kh-lime border border-kh-lime/30 bg-kh-lime/10 px-2 py-1 rounded text-[11px] no-print">
                    표의 칸을 클릭하여 수정
                  </div>
                </>
              )}
            </div>
            <button 
              onClick={handlePrint}
              className="flex items-center gap-2 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-all text-xs font-bold border border-white/20 no-print"
            >
              <Printer size={14} />
              인쇄/PDF
            </button>
          </div>
        </div>

        <style>{`
          @media print {
            @page { size: A3 landscape; margin: 0; }
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 10mm; }
            .print-section { border: none !important; border-radius: 0 !important; box-shadow: none !important; width: 100% !important; }
            .no-print { display: none !important; }
            .circulation-dark-header { background-color: #1e293b !important; color: white !important; padding: 15px 20px !important; margin-bottom: 5mm; }
            .vacation-table { border-collapse: collapse !important; width: 100% !important; table-layout: fixed !important; }
            .vacation-table th, .vacation-table td { border: 1px solid #e2e8f0 !important; padding: 4px 2px !important; font-size: 10px !important; line-height: 1.2 !important; }
            .vacation-table thead, .vacation-table .sticky { position: static !important; }
            .vacation-table .name-cell { position: static !important; background: white !important; width: 100px !important; min-width: 100px !important; max-width: 100px !important; font-size: 11px !important; }
            .vacation-table th[class*="w-[36px]"], .vacation-table td[class*="w-[36px]"] { width: 24px !important; min-width: 24px !important; max-width: 24px !important; }
            .team-cell { background-color: #f8fafc !important; font-size: 11px !important; padding: 6px 10px !important; border-top: 2px solid #e2e8f0 !important; }
            .vacation-table td div { border-radius: 0 !important; }
            .vacation-table td div[title="연차"] { background-color: #60a5fa !important; }
            .vacation-table td div[title*="반차"] { background-color: #fb923c !important; }
          }
        `}</style>

        <div className="overflow-auto border-t border-gray-100 relative flex-1 min-h-0">
          <table className="w-max min-w-full text-sm border-separate border-spacing-0 circulation-table vacation-table">
            <thead className="sticky top-0 z-40 bg-white">
              <tr className="z-50">
                <th className="sticky left-0 top-0 z-[60] bg-white border-b border-r border-gray-200 p-2 w-[120px] min-w-[120px] max-w-[120px]"></th>
                <th colSpan={julyDays.length} className="sticky top-0 bg-blue-50 border-b border-r border-gray-200 p-2 text-center text-blue-800 font-black tracking-widest z-40">7월</th>
                <th colSpan={augustDays.length} className="sticky top-0 bg-orange-50 border-b border-gray-200 p-2 text-center text-orange-800 font-black tracking-widest z-40">8월</th>
              </tr>
              <tr className="z-50">
                <th className="sticky left-0 top-[41px] z-[60] bg-white border-b border-r border-gray-200 px-6 py-2 w-[120px] min-w-[120px] max-w-[120px] font-bold text-gray-500 text-center">성명</th>
                {allSummerDays.map((day, i) => (
                  <th key={i} className={`sticky top-[41px] border-b border-r border-gray-200 w-[36px] min-w-[36px] max-w-[36px] text-center p-1 overflow-hidden z-40 ${day.isWeekend ? 'bg-red-50' : 'bg-gray-50'}`}>
                    <div className={`text-[10px] ${day.isWeekend ? 'text-red-400' : 'text-gray-400'}`}>{day.dayOfWeek}</div>
                    <div className={`text-xs font-bold ${day.isWeekend ? 'text-red-600' : 'text-gray-800'}`}>{day.dayNum}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white">
              {TEAMS.map(team => (
                <React.Fragment key={team}>
                  <tr className="sticky left-0 z-30">
                    <td colSpan={allSummerDays.length + 1} className="bg-blue-50/90 backdrop-blur-sm border-b border-r border-gray-200 px-4 py-2 font-black text-blue-800 text-xs tracking-tight text-left team-cell sticky left-0">
                      <div className="sticky left-4 w-fit">{team}</div>
                    </td>
                  </tr>
                  {memberList.filter(u => u.team === team).map((user) => (
                    <tr key={user.name} className="hover:bg-gray-50/50 group">
                      <td className="sticky left-0 z-20 bg-white border-b border-r border-gray-200 px-6 py-2 text-sm text-gray-800 font-bold whitespace-nowrap text-left name-cell shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-200 shrink-0"></div>
                          <span>{user.name}</span>
                        </div>
                      </td>
                      {allSummerDays.map((day, i) => {
                        const vac = vacations.find(v => v.name === user.name && v.date === day.dateStr);
                        return (
                          <td 
                            key={i} 
                            onClick={() => handleVacationClick(user.name, day.dateStr)}
                            title={`${user.name} ${day.dateStr} 클릭하여 휴가 설정 변경`}
                            className={`border-b border-r border-gray-100 text-center relative p-0 w-[36px] min-w-[36px] max-w-[36px] cursor-pointer hover:bg-amber-50/60 transition-colors ${day.isWeekend ? 'bg-red-50/30' : ''}`}
                          >
                            {vac && (
                              <div 
                                className={`absolute rounded-sm ${
                                  vac.type === '연차' ? 'inset-[2px] bg-blue-400' :
                                  vac.type === '오전반차' ? 'top-[2px] left-[2px] right-[2px] bottom-[50%] bg-orange-400' :
                                  vac.type === '오후반차' ? 'top-[50%] left-[2px] right-[2px] bottom-[2px] bg-orange-400' :
                                  'inset-[2px] bg-orange-400'
                                }`} 
                                title={`${vac.type}`}
                              >
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

    </div>
  );
};

export default CirculationBoard;
