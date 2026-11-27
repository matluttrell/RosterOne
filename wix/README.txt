WIX INTEGRATION — PREPARED, NOT INSTALLED

Target: existing RCYL site 2f08a4e3-8852-453d-8d94-c8a72b999b35,
https://www.rcyouthleague.com/. The site has Velo and Wix Members Area enabled.

This package uses an HTML Website component to display the independently running
app within a Wix /app page. Wix remains the public website and member sign-in.
The server/database still need a hosted deployment; uploading these files to Wix
Media Manager will not run the server. No Floot service is used.

Files:
- rosterone.web.js: backend web method; only approved signed-in members may call it.
- app-page.js: /app page code; waits for the HTML component ready message.

Connection setup, after a private HTTPS pilot server is available:
1. Provision the app's persistent database and league, then configure APP_ORIGIN,
   WIX_PARENT_ORIGIN=https://www.rcyouthleague.com and a strong WIX_BRIDGE_KEY.
2. Store that same value in Wix Secrets Manager as ROSTERONE_BRIDGE_KEY. Store the
   exact application HTTPS origin as ROSTERONE_ORIGIN. Never put either secret
   value in page code, client JavaScript, screenshots, source control or chat.
3. Install the @wix/secrets, @wix/essentials and @wix/site packages in the site's code environment.
4. Copy rosterone.web.js into backend/rosterone.web.js.
5. Create a members-only /app page with an HTML Website component, ID rosterOne,
   whose fixed URL is the application's HTTPS root. Set its accessible title to
   'RosterOne league app'. Add a Text element, ID appStatus. Use app-page.js.
6. Size the component generously in desktop and mobile layouts; validate scrolling
   and focus within the embedded app. This adapter does not assume a resize API.
7. Validate the actual published pilot/member flow with test accounts before adding
   the page to the main navigation. Wix preview supports member APIs only partially.
8. Verify server frame-ancestors and message origins match the actual published
   page. Do not fix a mismatch by permitting '*'. Check if Wix introduces any
   wrapper origin; this package intentionally rejects unverified parent origins.

Security design:
- Wix backend determines member identity. The browser supplies no identity/role.
- A backend-only shared credential is scoped to this RCYL site.
- Launch tickets expire after 60 seconds, are stored hashed, and can be used once.
- Browser app sessions expire after 2 hours and are held only in memory. No token
   in a URL, localStorage, or third-party cookie is required.
- Member sign-in creates a parent account only; directors/coaches are assigned
   separately by an authorized operator. No role selection exists in pilot mode.
- Exact parent origin and window source are checked inside the iframe.
- App sign-out revokes its session. The prepared Wix logout callback clears the
   embedded app and requests revocation. Cross-tab logout and immediate remote
   member-block synchronization still require production integration testing; an
   existing token can last up to two hours unless the app user is disabled.

Verification boundary:
The local service side is covered by automated tests. The Wix imports, packages,
member identity behavior, embedded frame origins and published flow must still be
validated in Wix. No Wix code, page, secret, permission or published content was
changed during preparation of this package.

Official references consulted:
https://dev.wix.com/docs/velo/apis/wix-web-module/introduction
https://dev.wix.com/docs/velo/apis/wix-members-backend/current-member/get-member
https://dev.wix.com/docs/api-reference/business-management/secrets/get-secret-value?apiView=SDK
https://dev.wix.com/docs/velo/apis/wix-fetch/introduction
https://dev.wix.com/docs/velo/velo-only-apis/$w/html-component/introduction
https://dev.wix.com/docs/velo/api-reference/$w/html-component/on-mouse-out

This is a Velo site integration, not a Wix CLI app extension. No generated extension
IDs or pretend CLI scaffold have been added.

Logout SDK reference:
https://dev.wix.com/docs/sdk/host-modules/site/authentication/on-logout
