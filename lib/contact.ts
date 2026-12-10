export const APP_BUILD_EMAIL = "info@talentsexplore.com";

export const APP_BUILD_MAILTO = `mailto:${APP_BUILD_EMAIL}?${new URLSearchParams({
  subject: "App development inquiry via Talents Explore",
  body: "Hello Talents Explore team,\n\nMy app idea:\n\nMy expected budget:\n\nName:\nEmail:\n",
}).toString()}`;
