import React, { forwardRef } from 'react';

const PrintableReport = forwardRef(({ reportData }, ref) => {
  if (!reportData) return <div ref={ref} className="hidden print:block">출력 데이터가 없습니다.</div>;

  const { weekLabel, meetingDate, attendanceData, tasks, projects, schedules } = reportData;

  // 필터링 및 정렬 유틸 (화면과 100% 동일한 정렬 규칙 적용)
  const statusOrder = { '진행 중': 1, '완료': 2, '보류': 3 };
  const sortTasks = (taskList) => {
    return [...taskList].sort((a, b) => {
      const codeA = a.task_code || 'ZZZ';
      const codeB = b.task_code || 'ZZZ';
      if (codeA !== codeB) {
        return codeA.localeCompare(codeB, 'ko', { numeric: true });
      }
      const stA = statusOrder[a.status] || 99;
      const stB = statusOrder[b.status] || 99;
      if (stA !== stB) return stA - stB;
      return (a.start_date || '').localeCompare(b.start_date || '');
    });
  };

  const filterByTeam = (teamName) => {
    const filtered = tasks.filter(t => t.team === teamName && (t.content || t.task_code));
    return sortTasks(filtered);
  };

  const noticeTasks = filterByTeam('공지사항');
  const commonTasks = filterByTeam('공통업무&행정');
  const smartTasks = filterByTeam('스마트 기술 개발팀');
  const digitalTasks = filterByTeam('디지털 기술 연구팀');
  const infraTasks = filterByTeam('인프라 BIM팀');
  const aiTasks = filterByTeam('AI 응용팀');
  const researchTasks = filterByTeam('연구과제');
  
  // 프로젝트 화면과 동일하게 정렬 (카테고리 -> 코드 오름차순)
  const catOrder = { 'AI': 1, 'BIM': 2, 'R&D': 3 };
  const rawProjects = projects?.filter(p => p.project_name && p.project_name.trim().length > 0) || [];
  const normalizedProjects = rawProjects.map(p => {
    const newP = { ...p };
    if (newP.project_code) {
      newP.project_code = newP.project_code.replace(/\s*-\s*/g, '-');
    }
    return newP;
  });
  const validProjects = normalizedProjects.sort((a, b) => {
    const catA = catOrder[a.category || '기타'] || 99;
    const catB = catOrder[b.category || '기타'] || 99;
    if (catA !== catB) return catA - catB;
    const codeA = a.project_code || a.sub_no || '';
    const codeB = b.project_code || b.sub_no || '';
    return codeB.localeCompare(codeA, 'ko', { numeric: true });
  });
  
  const validSchedules = schedules?.filter(s => s.content && s.content.trim().length > 0) || [];

  // 공통 테이블 헤더/셀 스타일 (인쇄 최적화)
  const Th = ({ children, className = '', rowSpan = 1 }) => (
    <th rowSpan={rowSpan} className={`border border-gray-400 bg-gray-100 text-center py-1.5 px-2 text-[10px] font-bold text-gray-800 break-keep ${className}`}>
      {children}
    </th>
  );
  
  const Td = ({ children, className = '', colSpan = 1 }) => (
    <td colSpan={colSpan} className={`border border-gray-400 py-1.5 px-2 text-[10px] text-gray-800 ${className}`}>
      {children}
    </td>
  );

  return (
    <div className="hidden print:block font-sans bg-white text-black p-4 w-full" ref={ref}>
      {/* ── 인쇄 공통 스타일 강제 주입 ── */}
      <style type="text/css" media="print">
        {`
          @page { size: A4; margin: 15mm; }
          html, body { 
            height: auto !important; 
            overflow: visible !important; 
            min-height: auto !important;
            -webkit-print-color-adjust: exact; 
            print-color-adjust: exact; 
            background: transparent; 
          }
          .page-break { page-break-after: always; }
          .break-inside-avoid { break-inside: avoid; }
        `}
      </style>

      {/* ── 헬퍼 함수 ── */}
      {(() => {
        const getISOWeekInfo = (dateStr) => {
          if (!dateStr) return { year: '', week: '' };
          const [y, m, day] = String(dateStr).split('-').map(Number);
          const d = new Date(y, m - 1, day);
          d.setHours(0, 0, 0, 0);
          d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
          const isoYear = d.getFullYear();
          const week1 = new Date(isoYear, 0, 4);
          const week = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
          return { year: String(isoYear), week };
        };

        const getPrintDateTime = () => {
          const now = new Date();
          const y = now.getFullYear();
          const m = String(now.getMonth() + 1).padStart(2, '0');
          const d = String(now.getDate()).padStart(2, '0');
          const hh = String(now.getHours()).padStart(2, '0');
          const mm = String(now.getMinutes()).padStart(2, '0');
          return `${y}.${m}.${d} ${hh}:${mm}`;
        };

        const { year: yearText, week: weekNum } = getISOWeekInfo(weekLabel);

        return (
          <>
            {/* ── 문서 헤더 ── */}
            <div className="flex justify-between items-end border-b-2 border-black pb-2 mb-4">
              <h1 className="text-2xl font-bold tracking-tight">
                R&D 센터 주간공정회의록
                {weekNum && <span className="text-lg ml-2 text-gray-700">({yearText}년 {weekNum}주차)</span>}
              </h1>
              <span className="text-[10px] text-gray-400 font-medium">{getPrintDateTime()}</span>
            </div>
          </>
        );
      })()}

      {/* ── 1. 기본 정보 & 참석자 정보 (Excel 포맷) ── */}
      <div className="mb-6 break-inside-avoid">
        <table className="w-full border-collapse">
          <colgroup>
            <col width="15%" />
            <col width="25%" />
            <col width="15%" />
            <col width="45%" />
          </colgroup>
          <tbody>
            <tr>
              <Th className="bg-gray-200">회의일시</Th>
              <Td className="text-center font-bold">{meetingDate?.replace(/-/g, '. ')}</Td>
              <Td className="text-center font-bold">{attendanceData?.total || 0} 인</Td>
              <Td></Td>
            </tr>
            {attendanceData?.teams?.map((team, idx) => (
              <tr key={team.label}>
                {idx === 0 && (
                  <Th rowSpan={attendanceData.teams.length} className="bg-gray-200">
                    참석인원
                  </Th>
                )}
                <Td className="text-center bg-gray-50/30">{team.label}</Td>
                <Td className="text-center">{team.count} 인</Td>
                <Td>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {team.names?.map(name => (
                      <span key={name} className="px-1.5 py-0.5 bg-gray-100 rounded text-[9px] font-medium text-gray-700">{name}</span>
                    ))}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── 2. 공지사항 ── */}
      <div className="mb-6 break-inside-avoid">
        <h2 className="text-[12px] font-bold mb-1 pl-1 border-l-4 border-black">공지사항</h2>
        {noticeTasks.length === 0 ? (
          <p className="text-[10px] text-gray-500 italic p-2 border border-gray-400 text-center bg-gray-50">등록된 공지사항이 없습니다.</p>
        ) : (
          <table className="w-full border-collapse table-fixed">
            <colgroup><col width="22%" /><col width="78%" /></colgroup>
            <thead>
              <tr><Th>기간</Th><Th>공지 내용</Th></tr>
            </thead>
            <tbody>
              {noticeTasks.map((t, i) => {
                const formatDateShort = (dStr) => {
                  if (!dStr || dStr === '-') return '-';
                  const p = dStr.split('-');
                  return p.length === 3 ? `${p[0].slice(-2)}.${p[1]}.${p[2]}` : dStr;
                };
                return (
                  <tr key={i}>
                    <Td className="text-center text-[9px]">{formatDateShort(t.start_date)} ~ {formatDateShort(t.end_date)}</Td>
                    <Td className="whitespace-pre-wrap">{t.content}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── 팀별 렌더링 헬퍼 ── */}
      {(() => {
        const formatAssignees = (assigneesStr) => {
          if (!assigneesStr) return '-';
          const list = assigneesStr.split(',').map(s => s.trim()).filter(Boolean);
          const chunks = [];
          for (let i = 0; i < list.length; i += 2) {
            chunks.push(list.slice(i, i + 2).join(', '));
          }
          return chunks.join('\n');
        };

        const formatDateShort = (dateStr) => {
          if (!dateStr || dateStr === '-') return '-';
          const parts = dateStr.split('-');
          if (parts.length === 3) {
            return `${parts[0].slice(-2)}.${parts[1]}.${parts[2]}`;
          }
          return dateStr;
        };

        const formatMeetingResult = (resStr) => {
          if (!resStr || resStr === '-') return '-';
          return resStr.replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (match, y, m, d) => `${y.slice(-2)}.${m}.${d}`);
        };

        const renderTeamTable = (teamName, teamTasks) => (
          <div key={teamName} className="mb-6">
            <h2 className="text-[12px] font-bold mb-1 pl-1 border-l-4 border-black">{teamName}</h2>
            {teamTasks.length === 0 ? (
               <p className="text-[10px] text-gray-500 italic p-2 border border-gray-400 text-center bg-gray-50">등록된 주간 업무가 없습니다.</p>
            ) : (
              <table className="w-full border-collapse table-fixed bg-white border border-gray-400">
                <colgroup>
                  <col width="8%" />
                  <col width="15%" />
                  <col width="6%" />
                  <col width="10%" />
                  <col width="10%" />
                  <col width="11%" />
                  <col width="40%" />
                </colgroup>
                <thead>
                  <tr>
                    <Th className="border-t-0 border-l-0">업무코드</Th>
                    <Th className="border-t-0">수행인원</Th>
                    <Th className="border-t-0">상태</Th>
                    <Th className="border-t-0">시작일</Th>
                    <Th className="border-t-0">마감일</Th>
                    <Th className="border-t-0">공유회의/<br/>결과보고</Th>
                    <Th className="border-t-0 border-r-0">주요내용</Th>
                  </tr>
                </thead>
                <tbody>
                  {teamTasks.map((t, i) => (
                    <tr key={i}>
                      <Td className="text-center font-mono text-[9px] border-l-0">{t.task_code || '-'}</Td>
                      <Td className="text-center whitespace-pre-wrap leading-tight">{formatAssignees(t.assignees || t.author)}</Td>
                      <Td className="text-center text-[9px]">{t.status || '-'}</Td>
                      <Td className="text-center text-[9px]">{formatDateShort(t.start_date)}</Td>
                      <Td className="text-center text-[9px]">{formatDateShort(t.end_date)}</Td>
                      <Td className="whitespace-pre-wrap text-[9px] text-center">{formatMeetingResult(t.meeting_result)}</Td>
                      <Td className="whitespace-pre-wrap text-[10px] border-r-0">{t.content}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );

        return (
          <>
            {renderTeamTable('공통업무&행정', commonTasks)}
            {renderTeamTable('스마트 기술 개발팀', smartTasks)}
            {renderTeamTable('디지털 기술 연구팀', digitalTasks)}
            {renderTeamTable('인프라 BIM팀', infraTasks)}
            {renderTeamTable('AI 응용팀', aiTasks)}
            {renderTeamTable('연구과제', researchTasks)}
          </>
        );
      })()}

      <div className="page-break"></div>

      {/* ── 3. 프로젝트 추진 현황 ── */}
      <div className="mb-6 mt-8">
        <h2 className="text-[12px] font-bold mb-1 pl-1 border-l-4 border-black">프로젝트 추진 및 수행 현황</h2>
        {validProjects.length === 0 ? (
          <p className="text-[10px] text-gray-500 italic p-2 border border-gray-400 text-center bg-gray-50">등록된 프로젝트가 없습니다.</p>
        ) : (
          <table className="w-full border-collapse table-fixed border border-gray-400">
            <colgroup>
              <col width="8%" />
              <col width="26%" />
              <col width="12%" />
              <col width="8%" />
              <col width="10%" />
              <col width="8%" />
              <col width="28%" />
            </colgroup>
            <thead>
              <tr>
                 <Th className="border-t-0 border-l-0">분류코드</Th>
                 <Th className="border-t-0">프로젝트명</Th>
                 <Th className="border-t-0">수행방식</Th>
                 <Th className="border-t-0">BIM용역비</Th>
                 <Th className="border-t-0">설계부서</Th>
                 <Th className="border-t-0">담당자</Th>
                 <Th className="border-t-0 border-r-0">수행현황</Th>
              </tr>
            </thead>
            <tbody>
              {validProjects.map((p, i) => {
                let methodStr = p.method || '';
                if(methodStr.includes(',')) methodStr = methodStr.split(',').map(s=>s.trim()).filter(Boolean).join('\n');
                return (
                 <tr key={i}>
                  <Td className="text-center font-mono text-[9px] border-l-0">{p.project_code || '-'}</Td>
                  <Td className="text-[9px] font-bold text-gray-800 break-all">{p.project_name}</Td>
                  <Td className="text-center text-[9px] whitespace-pre-wrap leading-tight">{methodStr || '-'}</Td>
                  <Td className="text-center text-[9px]">{p.bim_cost || '-'}</Td>
                  <Td className="text-center text-[9px]">{p.dept || '-'}</Td>
                  <Td className="text-center text-[9px]">{p.manager || '-'}</Td>
                  <Td className="whitespace-pre-wrap text-[9px] border-r-0">{p.status_detail || '-'}</Td>
                 </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ── 4. 주간일정 ── */}
      <div className="mb-6 mt-8">
        <h2 className="text-[12px] font-bold mb-1 pl-1 border-l-4 border-black">주간일정</h2>
        {validSchedules.length === 0 ? (
          <p className="text-[10px] text-gray-500 italic p-2 border border-gray-400 text-center bg-gray-50">등록된 일정이 없습니다.</p>
        ) : (
          <table className="w-full border-collapse table-fixed border border-gray-400">
            <colgroup>
              <col width="12%" />
              <col width="15%" />
              <col width="12%" />
              <col width="12%" />
              <col width="49%" />
            </colgroup>
            <thead>
              <tr><Th>업무분야</Th><Th>수행인원</Th><Th>시작일정</Th><Th>종료일정</Th><Th>상세업무</Th></tr>
            </thead>
            <tbody>
              {validSchedules.map((s, i) => {
                const formatAssignees = (assigneesStr) => {
                  if (!assigneesStr) return '-';
                  const list = assigneesStr.split(',').map(str => str.trim()).filter(Boolean);
                  const chunks = [];
                  for (let idx = 0; idx < list.length; idx += 2) {
                    chunks.push(list.slice(idx, idx + 2).join(', '));
                  }
                  return chunks.join('\n');
                };
                const formatDateShort = (dStr) => {
                  if (!dStr || dStr === '-') return '-';
                  const p = dStr.split('-');
                  return p.length === 3 ? `${p[0].slice(-2)}.${p[1]}.${p[2]}` : dStr;
                };
                return (
                  <tr key={i}>
                    <Td className="text-center font-bold text-[10px]">{s.schedule_type || '-'}</Td>
                    <Td className="text-center whitespace-pre-wrap leading-tight">{formatAssignees(s.assignees)}</Td>
                    <Td className="text-center text-[9px]">{formatDateShort(s.start_date)}</Td>
                    <Td className="text-center text-[9px]">{formatDateShort(s.end_date)}</Td>
                    <Td className="whitespace-pre-wrap text-[10px]">{s.content || '-'}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

    </div>
  );
});

export default PrintableReport;
