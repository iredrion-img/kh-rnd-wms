// 영구 숨김 인원 (주간공정회의/회람/현황판 등 모든 화면에서 제외)
export const HIDDEN_MEMBERS = ['강병주', '김동찬', '임문구'];

export const isHiddenMember = (userOrName) => {
  const name = typeof userOrName === 'string'
    ? userOrName.trim()
    : (userOrName?.name || '').trim();
  return HIDDEN_MEMBERS.includes(name);
};

// 신규 입사/합류 인원 시작일 기준 (YYYY-MM-DD)
// users.json에 joined_date / join_date 필드가 있으면 우선 사용하고, 없으면 아래 매핑을 사용합니다.
export const MEMBER_JOIN_DATES = {
  '강병운': '2026-11-23',
  '이용주': '2026-12-01',
};

export const getMemberJoinDate = (user) => {
  if (!user) return null;
  const direct = user.joined_date || user.join_date;
  if (direct) return String(direct).slice(0, 10);
  const name = (user.name || '').trim();
  return MEMBER_JOIN_DATES[name] || null;
};

/**
 * 기준 날짜(YYYY-MM-DD) 시점에 해당 인원이 재직/합류 상태인지 판별
 * 영구 숨김 인원이거나 기준 날짜가 입사일보다 이전이면 false 반환
 */
export const isMemberActiveOnDate = (user, referenceDateStr) => {
  if (isHiddenMember(user)) return false;
  if (!referenceDateStr) return true;
  const joinDate = getMemberJoinDate(user);
  if (!joinDate) return true;
  return String(referenceDateStr).slice(0, 10) >= joinDate;
};
