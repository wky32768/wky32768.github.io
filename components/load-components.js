// Shared UI behavior (header/nav/footer are pre-inlined at build/sync time for zero CLS,
// with a fallback loader if placeholder containers exist).
async function loadComponent(componentPath, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return null;
    try {
        const response = await fetch(componentPath);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const html = await response.text();
        const template = document.createElement('template');
        template.innerHTML = html.trim();
        container.replaceWith(template.content);
        return html;
    } catch (error) {
        console.error(`Error loading component ${componentPath}:`, error);
        return null;
    }
}

// Highlight current page link in navigation
function highlightCurrentPage() {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const navLinks = document.querySelectorAll('nav a');

    navLinks.forEach(link => {
        const href = link.getAttribute('href');
        if (href === currentPage || (currentPage === '' && href === 'index.html')) {
            link.classList.add('active');
            link.setAttribute('aria-current', 'page');
        }
    });
}

// Dark mode toggle (icon visibility is driven by CSS [data-theme="dark"] for zero flicker)
function setupThemeToggle() {
    const toggle = document.getElementById('themeToggle');
    if (!toggle) return;

    function syncLabel(theme) {
        const isDark = theme === 'dark';
        toggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        toggle.setAttribute('aria-pressed', String(isDark));
    }

    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    syncLabel(current);

    toggle.addEventListener('click', function () {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        if (next === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        try { localStorage.setItem('theme', next); } catch (e) {}
        syncLabel(next);
    });
}

// Footer copyright year
function setFooterYear() {
    const yearSpan = document.getElementById('footerYear');
    if (yearSpan) {
        yearSpan.textContent = new Date().getFullYear();
    }
}

// Use the editorial date rather than deployment timestamp
function setLastModifiedDate() {
    const target = document.getElementById('lastModifiedDate');
    if (!target) return;
    const value = typeof pageLastModified !== 'undefined' ? pageLastModified : '';
    if (value) target.textContent = value;
    else target.closest('.last-modified')?.remove();
}

// Mobile menu toggle and nav dropdowns
function setupMobileMenu() {
    const toggle = document.getElementById('navToggle');
    const menu = document.getElementById('navSection');
    const nav = document.querySelector('nav');
    if (!toggle || !menu || !nav) return;

    const mobile = window.matchMedia('(max-width: 1024px)');
    const dropdowns = Array.from(nav.querySelectorAll('.nav-dropdown'));

    toggle.setAttribute('aria-label', 'Toggle navigation menu');

    function closeDropdowns() {
        dropdowns.forEach(d => { d.open = false; });
    }

    function sync() {
        const hidden = mobile.matches && !menu.classList.contains('active');
        menu.setAttribute('aria-hidden', String(hidden));
        menu.inert = hidden;
    }

    function close() {
        toggle.classList.remove('active');
        menu.classList.remove('active');
        toggle.setAttribute('aria-expanded', 'false');
        closeDropdowns();
        sync();
    }

    toggle.addEventListener('click', () => {
        const expanded = menu.classList.toggle('active');
        toggle.classList.toggle('active', expanded);
        toggle.setAttribute('aria-expanded', String(expanded));
        sync();
    });

    menu.querySelectorAll('a').forEach(link => link.addEventListener('click', close));

    document.addEventListener('click', event => {
        if (!nav.contains(event.target)) {
            close();
        } else {
            dropdowns.forEach(d => {
                if (d.open && !d.contains(event.target)) d.open = false;
            });
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        const openDropdown = dropdowns.find(d => d.open);
        if (openDropdown) {
            openDropdown.open = false;
            openDropdown.querySelector('summary')?.focus();
            return;
        }
        if (mobile.matches && menu.classList.contains('active')) {
            close();
            toggle.focus();
        }
    });

    mobile.addEventListener('change', close);
    close();
}

// Back to top button (created dynamically if not already in DOM)
function setupBackToTop() {
    let btn = document.getElementById('backToTop');
    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'backToTop';
        btn.type = 'button';
        btn.className = 'back-to-top';
        btn.setAttribute('aria-label', 'Scroll back to top');
        btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
        document.body.appendChild(btn);
    }

    function toggleVisibility() {
        btn.classList.toggle('visible', window.scrollY > 360);
    }

    window.addEventListener('scroll', toggleVisibility, { passive: true });
    btn.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    toggleVisibility();
}

// Section entrance delays (non-home subpages)
function initAnimations() {
    if (document.body.classList.contains('academic-home')) return;
    const sections = document.querySelectorAll('section');
    sections.forEach((section, index) => {
        section.style.animationDelay = (index * 0.12) + 's';
    });
}

// Lazy click-to-load Bilibili iframe facades
function setupVideoFacades() {
    document.querySelectorAll('.video-facade').forEach(button => {
        button.addEventListener('click', () => {
            const src = button.dataset.src;
            const title = button.dataset.title || 'Embedded video player';
            if (!src) return;
            const iframe = document.createElement('iframe');
            iframe.src = src;
            iframe.title = title;
            iframe.allow = 'fullscreen; picture-in-picture; autoplay';
            iframe.allowFullscreen = true;
            button.replaceWith(iframe);
        });
    });
}

// Publication BibTeX toggle & copy
function setupCitations() {
    document.querySelectorAll('.citation-toggle').forEach(button => {
        const panel = document.getElementById(button.getAttribute('aria-controls'));
        if (!panel) return;
        button.addEventListener('click', () => {
            panel.hidden = !panel.hidden;
            button.setAttribute('aria-expanded', String(!panel.hidden));
        });
    });

    document.querySelectorAll('.citation-copy').forEach(button => {
        button.addEventListener('click', async () => {
            const panel = button.closest('.citation-panel');
            const text = panel.querySelector('code').textContent;
            const feedback = panel.querySelector('.citation-feedback');
            let copied = false;
            try {
                await navigator.clipboard.writeText(text);
                copied = true;
            } catch (error) {
                const field = document.createElement('textarea');
                field.value = text;
                field.style.cssText = 'position:fixed;left:-9999px;top:0';
                document.body.append(field);
                field.select();
                try { copied = document.execCommand('copy'); } catch (copyError) {}
                field.remove();
                button.focus();
            }
            feedback.textContent = copied ? 'Citation copied to clipboard.' : 'Copy was unavailable. Select the citation text and copy it manually.';
        });
    });
}

// Publication full-size figure modal
function setupFigureDialog() {
    const dialog = document.getElementById('figure-dialog');
    if (!dialog) return;
    const image = document.getElementById('figure-dialog-image');
    const title = document.getElementById('figure-dialog-title');
    let figureOpener = null;

    document.querySelectorAll('.figure-trigger').forEach(button => {
        const original = button.querySelector('img');
        const heading = button.closest('.publication-card').querySelector('.publication-title').textContent.trim();
        button.setAttribute('aria-label', 'View figure: ' + heading);
        button.addEventListener('click', () => {
            figureOpener = button;
            image.src = original.src;
            image.alt = original.alt;
            title.textContent = heading;
            dialog.showModal();
        });
    });

    dialog.querySelector('.figure-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => figureOpener?.focus());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
}

// Initialize everything on DOMContentLoaded
document.addEventListener('DOMContentLoaded', function () {
    const loaders = [];
    if (document.getElementById('header-container')) loaders.push(loadComponent('components/header.html', 'header-container'));
    if (document.getElementById('nav-container')) loaders.push(loadComponent('components/nav.html', 'nav-container'));
    if (document.getElementById('footer-container')) loaders.push(loadComponent('components/footer.html', 'footer-container'));

    Promise.all(loaders).then(() => {
        highlightCurrentPage();
        setupMobileMenu();
        setupThemeToggle();
        setFooterYear();
        setLastModifiedDate();
        setupBackToTop();
        initAnimations();
        setupVideoFacades();
        setupCitations();
        setupFigureDialog();
    });
});
