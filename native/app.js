/* Android app integration. Only scripts/build-www.mjs adds this file, so the website never loads it. */
(() => {
  'use strict';
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.()) return;
  const {App, Browser, Clipboard} = cap.Plugins;
  const REDIRECT = 'io.github.nextgencoders05.bchess://login';
  // Public website address, for links shared with other people. Example: 'https://example.com/'
  const SITE_URL = '';
  const $ = id => document.getElementById(id);

  // ---------- Google sign-in: system browser, then back through the app link (PKCE) ----------
  const auth = window.sb.auth;
  const startOAuth = auth.signInWithOAuth.bind(auth);
  auth.signInWithOAuth = async request => {
    const result = await startOAuth({
      ...request,
      options: {...request.options, redirectTo: REDIRECT, skipBrowserRedirect: true}
    });
    if (!result.error) await Browser.open({url: result.data.url});
    return result;
  };

  async function handleUrl(value) {
    if (!value?.startsWith(REDIRECT)) return;
    const url = new URL(value);
    const params = new URLSearchParams(url.search || url.hash.slice(1));
    const code = params.get('code');
    // Android can hand the same link over again when the app is reopened.
    if (code && localStorage.getItem('bChessLastLoginCode') === code) return;
    Browser.close().catch(() => {});
    if (!code) {
      const reason = params.get('error_description') || params.get('error');
      if (reason && params.get('error') !== 'access_denied') alert('Sign-in issue: ' + reason);
      return;
    }
    localStorage.setItem('bChessLastLoginCode', code);
    const {error} = await auth.exchangeCodeForSession(code);
    if (error) alert('Sign-in issue: ' + error.message);
  }
  App.addListener('appUrlOpen', ({url}) => handleUrl(url));
  App.getLaunchUrl().then(launch => handleUrl(launch?.url)).catch(console.warn);

  // ---------- Clipboard ----------
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {writeText: text => Clipboard.write({string: String(text)})}
  });

  // Inside the app the page address is https://localhost, which is no use to a friend.
  document.addEventListener('DOMContentLoaded', () => {
    window.copyFriendLink = (friendId, friendName) => {
      if (!SITE_URL) return alert('Friend links are not ready in this test app. Your friend can search for "' + friendName + '" instead.');
      const link = SITE_URL + '?addfriend=' + encodeURIComponent(friendId);
      navigator.clipboard.writeText(link).then(() => alert('Friend request link copied for ' + friendName + '.')).catch(() => alert(link));
    };
  });

  // ---------- Stop music while the app is in the background ----------
  const playing = new Set();
  let resume = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    if (this.id !== 'remoteAudio' && !this.muted) {
      if (document.hidden) { resume.push(this); return Promise.resolve(); }
      playing.add(this);
    }
    return play.call(this);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resume = [...playing].filter(media => !media.paused && !media.ended);
      resume.forEach(media => media.pause());
      playing.clear();
    } else {
      // Leaving a mode clears its source, so only media that still has one restarts.
      resume.splice(0).forEach(media => { if (media.getAttribute('src')) media.play().catch(() => {}); });
    }
  });

  // ---------- Back button: close what is on top, then leave a match only after its own confirmation ----------
  const visible = el => !!el && !el.hidden && el.getClientRects().length > 0;
  // Overlay id -> its own close button. Null: the player must finish this step first.
  const overlays = [
    ['termsModal', null], ['skillModal', null],
    ['promotionModal', 'cancelPromotionBtn'],
    ['preferencesModal', 'preferencesClose'],
    ['matchReviewModal', 'closeMatchReviewBtn'],
    ['playerProfileModal', 'closePlayerProfileBtn'],
    ['friendTimeModal', 'cancelFriendTimeBtn'],
    ['profileModal', 'cancelProfileBtn'],
    ['friendsModal', 'closeFriendsModalBtn'],
    ['booksModal', 'closeBooksModalX'],
    ['adminLoginModal', 'adminLoginCloseX'],
    ['adminDashboard', 'adminDashClose'],
    ['friendMatchResultPanel', 'resultCloseBtn'],
    ['waitingOverlay', 'cancelChallengeBtn']
  ];
  function goBack() {
    const dialog = [...document.querySelectorAll('dialog[open]')].pop();
    if (dialog) {
      if (dialog.dispatchEvent(new Event('cancel', {cancelable: true}))) dialog.close();
      return true;
    }
    for (const [id, closeId] of overlays) {
      if (!visible($(id))) continue;
      const button = closeId && $(closeId);
      if (!visible(button)) return false;
      button.click();
      return true;
    }
    if (visible($('mobileMorePanel'))) { $('mobileMoreBtn').click(); return true; }
    if (visible($('appMenu'))) { $('appMenuBtn').click(); return true; }
    if (visible($('challengeNotificationBox'))) { $('challengeNotificationBtn').click(); return true; }
    if (visible($('playerSearchResults'))) { $('playerSearchClearBtn').click(); return true; }
    if (visible($('orCloseBtn'))) { $('orCloseBtn').click(); return true; }
    if (window.bchessTournamentActive) return false;
    if (currentRoomCode || quickBot) { leaveFriendGame(); return true; }
    // A game against the bot stays on the board; the app just goes to the background.
    if (currentMode === 'bot' && game.history().length) return false;
    if (currentMode !== 'analysis' || document.body.classList.contains('puzzle-mode') || visible($('tournamentPanel'))) {
      $('modeAnalyzeBtn').click();
      return true;
    }
    return false;
  }
  App.addListener('backButton', () => { if (!goBack()) App.minimizeApp(); });
  window.BChessNative = {goBack, handleUrl};
})();
