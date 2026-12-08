/**
 * Which sidebar tabs are open to show their sub-tabs, kept in a cookie so the
 * server draws the sidebar the way it was left and nothing jumps once the page
 * has loaded.
 */

export const SIDEBAR_COOKIE = 'os-sidebar'

export const SIDEBAR_GROUP_IDS = ['work', 'money', 'files', 'marketing']

/** The cookie's value as group ids; anything unknown is dropped. */
export const openGroupsFrom = (value) =>
  String(value ?? '')
    .split('.')
    .filter((id) => SIDEBAR_GROUP_IDS.includes(id))

export const sidebarCookieFor = (ids) =>
  `${SIDEBAR_COOKIE}=${ids.filter((id) => SIDEBAR_GROUP_IDS.includes(id)).join('.')}; path=/; max-age=31536000; samesite=lax`
