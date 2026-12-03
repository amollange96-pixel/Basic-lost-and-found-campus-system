// ============================================================
// SHARED API BASE CONFIGURATION
// - Same-origin ('/api') when served by local Docker / Node / Python server
// - Connects to local Docker backend ('http://localhost:5000/api') when
//   hosted on GitHub Pages (https://*.github.io) or opened from file://
// - Supports optional ?api=<url> override persisted in localStorage
// ============================================================

(function configureApiBase() {
    var DEFAULT_LOCAL_DOCKER_API = 'http://localhost:5000/api';
    var params = new URLSearchParams(window.location.search);
    var override = params.get('api');

    if (override) {
        var cleaned = override.replace(/\/+$/, '');
        if (!cleaned.endsWith('/api')) {
            cleaned += '/api';
        }
        try {
            localStorage.setItem('CAMPUS_API_BASE', cleaned);
        } catch (e) {
            // Ignore storage errors in restricted browsing modes
        }
        window.CAMPUS_API_BASE = cleaned;
        return;
    }

    try {
        var stored = localStorage.getItem('CAMPUS_API_BASE');
        if (stored) {
            window.CAMPUS_API_BASE = stored;
            return;
        }
    } catch (e) {
        // Ignore storage errors
    }

    var host = window.location.hostname;
    var protocol = window.location.protocol;
    if (protocol === 'file:' || host.endsWith('github.io')) {
        window.CAMPUS_API_BASE = DEFAULT_LOCAL_DOCKER_API;
        return;
    }

    window.CAMPUS_API_BASE = '/api';
})();
