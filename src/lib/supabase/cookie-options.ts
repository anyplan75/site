/**
 * Auth 쿠키는 요청 호스트에만 둡니다.
 * Domain=.anyplan.me 를 쓰지 않아 hub.anyplan.me 세션이
 * 공개 사이트·Smart 소개 호스트와 섞이지 않습니다.
 */
export const supabaseAuthCookieOptions = {
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
};
