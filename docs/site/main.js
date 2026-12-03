async function getOS() {
    if (
        navigator.userAgentData &&
        navigator.userAgentData.getHighEntropyValues
    ) {
        try {
            const { platform, platformVersion } =
                await navigator.userAgentData.getHighEntropyValues([
                    'platform',
                    'platformVersion',
                ]);

            if (platform === 'Windows') {
                const majorVersion = parseInt(
                    platformVersion?.split('.')[0],
                    10
                );
                return majorVersion >= 13 ? 'Windows 11' : 'Windows 10';
            }
            if (platform) return platform;
        } catch {
            // Fall through to userAgent check
        }
    }

    const ua = navigator.userAgent;
    const isTouchMac =
        navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

    if (isTouchMac || /iPad|iPhone|iPod/.test(ua)) return 'iOS';
    if (/Android/i.test(ua)) return 'Android';
    if (/Windows NT/i.test(ua)) return 'Windows';
    if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
    if (/CrOS/i.test(ua)) return 'Chrome OS';
    if (/Linux|X11/i.test(ua)) return 'Linux';

    return 'Unknown';
}

function mapOSKey(detectedOS) {
    if (!detectedOS) return null;
    if (detectedOS.startsWith('Windows')) return 'windows';
    if (detectedOS === 'macOS') return 'macos';
    if (detectedOS === 'Linux') return 'linux';
    return null;
}

function initInstallTabs(defaultPlatform) {
    const tabs = Array.from(document.querySelectorAll('.install-tab'));
    const panels = {
        windows: document.getElementById('panel-windows'),
        macos: document.getElementById('panel-macos'),
        linux: document.getElementById('panel-linux'),
    };

    function activateTab(platformKey, focusTab = false) {
        if (!panels[platformKey]) return;

        tabs.forEach((tab) => {
            const isSelected = tab.dataset.platform === platformKey;
            tab.setAttribute('aria-selected', isSelected ? 'true' : 'false');
            tab.tabIndex = isSelected ? 0 : -1;
            if (isSelected && focusTab) {
                tab.focus();
            }
        });

        Object.entries(panels).forEach(([key, panel]) => {
            panel.hidden = key !== platformKey;
        });
    }

    tabs.forEach((tab, idx) => {
        tab.addEventListener('click', () => {
            activateTab(tab.dataset.platform, false);
        });

        tab.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const delta = e.key === 'ArrowRight' ? 1 : -1;
                const nextIdx = (idx + delta + tabs.length) % tabs.length;
                activateTab(tabs[nextIdx].dataset.platform, true);
            }
        });
    });

    activateTab(
        defaultPlatform && panels[defaultPlatform]
            ? defaultPlatform
            : 'windows',
        false
    );
}

(async function initSite() {
    const OWNER = 'wrlokKarna';
    const REPO = 'novelty';

    const repoUrl = `https://github.com/${OWNER}/${REPO}`;
    const releasesUrl = `${repoUrl}/releases`;
    document.getElementById('repo-link').href = repoUrl;
    document.getElementById('all-releases-btn').href = releasesUrl;

    const statusEl = document.getElementById('release-status');
    statusEl.classList.remove('is-warning');
    const badgeEl = document.getElementById('canary-badge');
    const notesTitleEl = document.getElementById('release-notes-title');
    const notesBodyEl = document.getElementById('release-notes-body');
    const heroCanaryBtn = document.getElementById('hero-canary-btn');

    const cards = {
        windows: document.getElementById('card-windows'),
        macos: document.getElementById('card-macos'),
        linux: document.getElementById('card-linux'),
    };

    const canaryLinks = {
        windows: document.getElementById('dl-canary-windows'),
        macos: document.getElementById('dl-canary-macos'),
        linux: document.getElementById('dl-canary-linux'),
    };

    const stableButtons = {
        windows: document.getElementById('dl-stable-windows'),
        macos: document.getElementById('dl-stable-macos'),
        linux: document.getElementById('dl-stable-linux'),
    };

    const detectedOS = await getOS();
    const activeKey = mapOSKey(detectedOS);

    initInstallTabs(activeKey);

    if (activeKey) {
        cards[activeKey].classList.add('is-active-os');
        stableButtons[activeKey].classList.add('btn-primary');
        ///heroCanaryBtn.textContent = `Download Canary (${detectedOS})`;
    }

    function applyPlatformAssets(release, targets, channelPrefix) {
        const matched = {
            windows: false,
            macos: false,
            linux: false,
        };

        const label =
            channelPrefix === 'Canary'
                ? //? 'Download Canary Build →'
                  'Canary'
                : 'Stable';
        /*
        function setLinkLabel(el, text, isCanary) {
            el.textContent = text;
            if (isCanary) {
                el.appendChild(createArrowIcon());
            }
        }

        */

        for (const asset of release.assets || []) {
            const name = asset.name.toLowerCase();
            if (name.includes('windows')) {
                targets.windows.href = asset.browser_download_url;
                /*
                setLinkLabel(
                    targets.windows,
                    label,
                    channelPrefix === 'Canary'
                );
              */
                targets.windows.textContent = label;
                targets.windows.target = '_blank';
                targets.windows.rel = 'noopener';
                matched.windows = true;
            } else if (name.includes('macos')) {
                targets.macos.href = asset.browser_download_url;
                //setLinkLabel(targets.macos, label, channelPrefix === 'Canary');
                targets.macos.textContent = label;
                targets.macos.target = '_blank';
                targets.macos.rel = 'noopener';
                matched.macos = true;
            } else if (name.includes('linux')) {
                targets.linux.href = asset.browser_download_url;
                //setLinkLabel(targets.linux, label, channelPrefix === 'Canary');
                targets.linux.textContent = label;
                targets.linux.target = '_blank';
                targets.linux.rel = 'noopener';
                matched.linux = true;
            }
        }

        if (!matched.windows && channelPrefix === 'Stable') {
            targets.windows.href = './unavailable.html?platform=Windows';
        }
        if (!matched.macos && channelPrefix === 'Stable') {
            targets.macos.href = './unavailable.html?platform=macOS';
        }
        if (!matched.linux && channelPrefix === 'Stable') {
            targets.linux.href = './unavailable.html?platform=Linux';
        }
    }

    function formatDate(isoString) {
        if (!isoString) return 'Unknown date';
        const d = new Date(isoString);
        return Number.isNaN(d.getTime())
            ? isoString
            : d.toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
              });
    }

    try {
        const res = await fetch(
            `https://api.github.com/repos/${OWNER}/${REPO}/releases?per_page=30`
        );
        if (!res.ok) throw new Error(`GitHub API returned ${res.status}`);

        const releases = await res.json();
        const sorted = [...releases].sort(
            (a, b) =>
                new Date(b.published_at || b.created_at || 0) -
                new Date(a.published_at || a.created_at || 0)
        );

        const canaryRelease = sorted.find(
            (r) =>
                !r.draft &&
                ((r.tag_name && r.tag_name.startsWith('canary-build-')) ||
                    r.prerelease)
        );

        const stableRelease = sorted.find(
            (r) =>
                !r.draft &&
                !r.prerelease &&
                !(r.tag_name && r.tag_name.startsWith('canary-build-')) &&
                Array.isArray(r.assets) &&
                r.assets.length > 0
        );

        if (canaryRelease) {
            badgeEl.textContent = canaryRelease.tag_name;
            applyPlatformAssets(canaryRelease, canaryLinks, 'Canary');
            notesTitleEl.textContent = `${canaryRelease.name || canaryRelease.tag_name} (${formatDate(canaryRelease.published_at)})`;
            notesBodyEl.textContent =
                canaryRelease.body && canaryRelease.body.trim()
                    ? canaryRelease.body.trim()
                    : 'No release notes provided for this build.';

            if (activeKey && canaryLinks[activeKey].href) {
                heroCanaryBtn.href = canaryLinks[activeKey].href;
                heroCanaryBtn.target = '_blank';
                heroCanaryBtn.rel = 'noopener';
            }
        } else {
            notesTitleEl.textContent = 'Canary Release Notes';
            notesBodyEl.textContent = 'No Canary release found yet.';
        }

        if (stableRelease) {
            applyPlatformAssets(stableRelease, stableButtons, 'Stable');
        }

        const hasMissingData = !canaryRelease || !stableRelease;
        if (hasMissingData) {
            statusEl.classList.add('is-warning');
        }

        const canarySummary = canaryRelease
            ? `Canary: <a href="${canaryRelease.html_url}" target="_blank" rel="noopener">${canaryRelease.tag_name}</a> (${formatDate(canaryRelease.published_at)})`
            : 'Canary: none yet';

        const stableSummary = stableRelease
            ? `Stable: <a href="${stableRelease.html_url}" target="_blank" rel="noopener">${stableRelease.tag_name}</a> (${formatDate(stableRelease.published_at)})`
            : 'Stable: no executable published yet (download buttons open a warning notice)';

        statusEl.innerHTML = `${canarySummary} &middot; ${stableSummary}`;
    } catch (err) {
        statusEl.classList.add('is-warning');
        statusEl.innerHTML = `Could not auto-load release info. Browse all downloads on <a href="${releasesUrl}" target="_blank" rel="noopener">GitHub Releases</a>.`;
        notesTitleEl.textContent = 'Release Notes Unavailable';
        notesBodyEl.textContent =
            'Could not fetch release notes from GitHub right now.';
    }
})();

function createArrowIcon() {
    const wrapper = document.createElement('span');
    wrapper.className = 'canary-arrow-icon';
    wrapper.innerHTML = `
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="icon icon-tabler icons-tabler-outline icon-tabler-arrow-up-right"
        >
            <path stroke="none" d="M0 0h24v24H0z" fill="none" />
            <path d="M17 7l-10 10" />
            <path d="M8 7l9 0l0 9" />
        </svg>
    `;
    return wrapper;
}

const externalLinks = document.querySelectorAll(
    '.canary-text-link, .external-text-link'
);
externalLinks.forEach((btn) => {
    btn.appendChild(createArrowIcon());
});
