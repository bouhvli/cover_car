# Research & strategy: login screen (fabric scrap app)

Tags: **[E]** evidence (source or code), **[A]** assumption or design judgement. No users were observed.

## Users
- Production, quality and supervisors with existing accounts; same rights [E brief]. French default, also English and Spanish.
- Desktop and phone [E]. Shop floor conditions (glare, gloves, standing, noise, interruptions), shared versus personal devices, typing skill and password manager use are all unknown [A]. Design for one hand, large targets, high contrast and a possibly shared screen.
- Frequency: the session lasts a fixed 7 days and is not renewed by use [E `server/http.ts`]. So at least weekly per device, and passwords may be poorly remembered [A].

## Job
"When I have scrap to record, I want to get into the app at once, so I can enter it and go back to my work." Second job: "When I cannot get in, I want to know why and what to do next."

## Success
**Action:** Sign in. **Outcome:** scrap gets recorded promptly and under the right account.
**Measure (targets are [A]):** at least 9 of 10 sign-ins succeed first try; under 15 s typed on a phone, under 5 s with autofill. There is no analytics, so time it by observation.

## Recommendations, ranked by impact

| # | Recommendation | Basis |
|---|---|---|
| 1 | **Show/hide password** button in the field: `type="button"`, hidden by default, state announced, at least 44px wide, re-hidden on submit. | [E] NIST SHOULD; W3C; web.dev; GOV.UK |
| 2 | **Forgotten password help** in place of "No account?" as the lead: "a colleague can set a new one in Settings > Users". Cover no account and blocked account in the same short line. Plain text, not a fake "Forgot?" link. Keep it visible, and repeat or emphasise it after a failure. | [E] flow exists; wording and placement [A] |
| 3 | **Say why they are back:** a neutral "Your session ended. Sign in again." above the form (`err_unauthenticated` already exists). Nothing after a deliberate sign-out. Do not claim expiry (password change and deactivation also end sessions) or that typed work was kept. | [E] DWP pattern explains timeouts; code |
| 4 | **Errors that lead to an action**, one persistent `role="alert"` area near the button. Credentials: stay generic, never say which field or that an account is deactivated; return focus to the password and select it. Network: check connection, retry. Server: not your password, retry later. Keep both values for network and server. | [E] generic wording (GOV.UK); focus and recovery [A] |
| 5 | **Lockout message:** wait up to 15 minutes, then try again. Say that retrying now will not help. Do not suggest a password reset as the fix: it does not clear the lock. No countdown (the server sends no time) and no "attempts left". | [E] `server/app.ts` |
| 6 | **Keep password managers and paste working:** real `<form>`, `type="email"`, `autocomplete="username"` and `current-password`, stable `name` and `id`, no paste blocking, inputs at 16px or more (already true). Do not prefill or remember the email yourself (shared devices). | [E] NIST SHALL (managers, autofill); WCAG 3.3.8; web.dev. No-prefill [A] |
| 7 | **Visible busy state** with text ("Signing in…") and no double submit. Check that focus is not lost when the button disables. | [E] web.dev (double click); label and focus [A] |
| 8 | **Phone layout:** form first, fields and button visible above the keyboard at 320px; remove or shrink the 120px drawing. Put the app's name and mark beside the form. | [A], from the current screenshot |
| 9 | **Language:** keep the three native names, no flags, `lang` on each; make it easy to see without competing with the form (for example top corner). Switching must keep typed values and translate any visible error. | [E] native names, no flags (USWDS, W3C); top placement [A] |
| 10 | **Caps Lock hint** under the password field, when detectable (desktop). | [E] PatternFly convention; low impact |

**Keep:** one column of email, password and button; labels above fields; no "remember me"; return to the same URL after sign-in.

**One open choice:** GOV.UK clears the password after a wrong attempt. With a show button, I suggest keeping it, selected, so a typo can be checked or overtyped [A]. Clear it if shared screens prove common.

## Scope
- **In:** this screen and its states: idle, busy, `bad_credentials`, `too_many_attempts`, `network`, `server`, session ended, signed out.
- **Out:** sign-up, email reset, SSO, server changes, dark theme, "remember me", any database data.
- **System absorbs** [Tesler]: page return, language, email trimming and lowercasing (already done), knowing whether a session ended. In an open tab the app knows a user was signed in. After a reload or reopening it needs a client-only flag in `localStorage` (set at sign-in, cleared at sign-out, no email or name) [A].

## Risks and regulatory flags
- **Site-wide lockout** [E code, A network]: besides 8 failures per email and address, 40 failures from one address in 15 minutes block everyone there. A factory behind one public address shares it. The screen receives the same code for both, so wording must not say "your account is locked".
- **Lost work** [E code]: on expiry the login replaces the page, and only language and project are stored in the browser, so unsaved typing is likely lost. The login cannot fix this.
- **Shared devices** [E code, A use]: a session stays open up to 7 days, so entries may be logged under a colleague's name. Sign-out also shows the login if the request fails offline, while the cookie stays valid.
- **No recovery** if the only active user forgets the password [E no email reset].
- **Value and viability:** low; small change to an existing screen. **Feasibility:** all recommendations are client-only.
- **Accessibility:** WCAG 2.2 AA is required by the brief. Internal tool, so no AI Act or consent issue identified; legal applicability of the EAA was not assessed.

## Assumptions to validate (3 people, think aloud)
1. **Phone sign-in is easy on the floor.** "You are at your station with a new scrap piece. Sign in on your phone and start the entry." Watch keyboard cover, typos, autofill, glare.
2. **People know what to do when stuck.** "You no longer remember your password. Show me what you would do."
3. **The session message is understood.** Show the screen after an ended session: "What happened, and what do you expect after signing in?"

Also ask: are devices shared, and do all phones use the same network?

## Sources
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)
- [WCAG 3.3.8 Accessible Authentication](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html)
- [web.dev sign-in form practices](https://web.dev/articles/sign-in-form-best-practices)
- [GOV.UK password input](https://design-system.service.gov.uk/components/password-input)
- [DWP session timeout](https://design-system.dwp.gov.uk/manage-a-session-timeout) (search summary only)
- [USWDS language selection](https://designsystem.digital.gov/patterns/select-a-language/three-or-more-languages/) and [W3C i18n](https://www.w3.org/International/questions/qa-navigation-select) (search summaries only)
- [PatternFly login page](https://www.patternfly.org/components/login-page/design-guidelines) (search summary only)
