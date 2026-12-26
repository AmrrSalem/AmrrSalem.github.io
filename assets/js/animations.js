/* =============================================================================
   ANIMATIONS
   Scroll progress, hero network, portrait tilt, staggered reveals, timeline fill.
   ============================================================================= */

(() => {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Scroll progress bar and timeline fill, at most once per frame
    const initScrollEffects = () => {
        const bar = document.createElement('div');
        bar.className = 'scroll-progress';
        bar.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bar);

        const timeline = document.querySelector('.timeline');
        let queued = false;

        const update = () => {
            queued = false;
            const max = document.documentElement.scrollHeight - innerHeight;
            bar.style.transform = `scaleX(${max > 0 ? Math.min(scrollY / max, 1) : 0})`;

            if (timeline && !reduceMotion) {
                const rect = timeline.getBoundingClientRect();
                const progress = (innerHeight * 0.7 - rect.top) / rect.height;
                timeline.style.setProperty('--timeline-progress', Math.min(Math.max(progress, 0), 1));
            }
        };

        const queue = () => {
            if (!queued) {
                queued = true;
                requestAnimationFrame(update);
            }
        };

        addEventListener('scroll', queue, { passive: true });
        addEventListener('resize', queue);
        update();
    };

    // Headline words arrive one by one; icons inside the heading are left alone
    const initHeadline = () => {
        const heading = document.querySelector(
            '.hero h1, .blog-hero h1, .article-header h1, .page-header h1'
        );
        if (!heading) return;

        let i = 0;
        [...heading.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).forEach((node) => {
            const parts = node.textContent.split(/(\s+)/).filter(Boolean).map((part) => {
                if (!part.trim()) return ' ';
                const span = document.createElement('span');
                span.className = 'word';
                span.style.setProperty('--i', i++);
                span.textContent = part;
                return span;
            });
            node.replaceWith(...parts);
        });
        heading.classList.add('words-split');
    };

    // Drifting network of connected points behind the hero
    const initHeroNetwork = () => {
        const hero = document.querySelector('.hero, .blog-hero, .article-header');
        if (!hero) return;

        const canvas = document.createElement('canvas');
        canvas.className = 'hero-network';
        canvas.setAttribute('aria-hidden', 'true');
        hero.insertBefore(canvas, hero.querySelector('.hero-container') ?? hero.firstChild);

        const ctx = canvas.getContext('2d');
        const LINK = 140;
        const pointer = { x: -9999, y: -9999 };
        let width = 0;
        let height = 0;
        let nodes = [];
        let frame = null;
        let last = 0;

        const resize = () => {
            const dpr = Math.min(devicePixelRatio || 1, 2);
            const oldWidth = width;
            width = hero.clientWidth;
            height = hero.clientHeight;
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            // Keep the points when only the height changes (typing, mobile toolbars)
            if (width !== oldWidth) {
                const count = Math.min(Math.round((width * height) / 16000), 70);
                nodes = Array.from({ length: count }, () => ({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    vx: (Math.random() - 0.5) * 24,
                    vy: (Math.random() - 0.5) * 24,
                    r: 1 + Math.random() * 1.5
                }));
            }
        };

        const link = (a, b, strength) => {
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            if (distance >= LINK) return;
            ctx.strokeStyle = `rgba(165, 243, 252, ${(1 - distance / LINK) * strength})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        };

        const draw = (now) => {
            const dt = Math.min((now - last) / 1000, 0.05);
            last = now;
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = 'rgba(207, 250, 254, 0.55)';

            nodes.forEach((node, i) => {
                node.x += node.vx * dt;
                node.y += node.vy * dt;
                if (node.x < 0) node.vx = Math.abs(node.vx);
                if (node.x > width) node.vx = -Math.abs(node.vx);
                if (node.y < 0) node.vy = Math.abs(node.vy);
                if (node.y > height) node.vy = -Math.abs(node.vy);

                ctx.beginPath();
                ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
                ctx.fill();
                for (let j = i + 1; j < nodes.length; j++) link(node, nodes[j], 0.25);
                link(node, pointer, 0.6);
            });

            frame = requestAnimationFrame(draw);
        };

        new ResizeObserver(resize).observe(hero);

        // Only animate while the hero is on screen
        new IntersectionObserver((entries) => {
            const visible = entries[entries.length - 1].isIntersecting;
            if (visible && frame === null) {
                last = performance.now();
                frame = requestAnimationFrame(draw);
            } else if (!visible && frame !== null) {
                cancelAnimationFrame(frame);
                frame = null;
            }
        }).observe(hero);

        hero.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse') return;
            const rect = hero.getBoundingClientRect();
            pointer.x = e.clientX - rect.left;
            pointer.y = e.clientY - rect.top;
        });
        hero.addEventListener('pointerleave', () => {
            pointer.x = pointer.y = -9999;
        });
    };

    const initPortraitTilt = () => {
        const area = document.querySelector('.hero-image');
        const card = area?.querySelector('.hero-image-placeholder');
        if (!card || !matchMedia('(hover: hover)').matches) return;

        area.addEventListener('pointermove', (e) => {
            const rect = area.getBoundingClientRect();
            const x = (e.clientX - rect.left) / rect.width - 0.5;
            const y = (e.clientY - rect.top) / rect.height - 0.5;
            card.style.setProperty('--tilt-x', `${-y * 14}deg`);
            card.style.setProperty('--tilt-y', `${x * 14}deg`);
        });
        area.addEventListener('pointerleave', () => {
            card.style.removeProperty('--tilt-x');
            card.style.removeProperty('--tilt-y');
        });
    };

    // Counts up to figures such as "$75K", "87%" or "4.8x"
    const countUp = (element) => {
        const text = element.textContent;
        const match = text.match(/^(\D*)(\d+(?:\.\d+)?)(\D*)$/);
        if (!match) return;

        const [, prefix, number, suffix] = match;
        const decimals = (number.split('.')[1] || '').length;
        const start = performance.now();
        const step = (now) => {
            const t = Math.min(Math.max(now - start, 0) / 1200, 1);
            const value = number * (1 - (1 - t) ** 3);
            element.textContent = t < 1 ? prefix + value.toFixed(decimals) + suffix : text;
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };

    // Cards that scroll into view together appear one after another
    const initReveals = () => {
        const items = document.querySelectorAll(
            '.highlight-box li, .skill-category, .education-card, .cert-card, .project-card, ' +
            '.blog-card, .content-card, .progress-fill, .stat-card, .success-box, .warning-box, ' +
            '.article-content .timeline-item, .author-section, .share-section'
        );

        const observer = new IntersectionObserver((entries) => {
            entries.filter((entry) => entry.isIntersecting).forEach(({ target }, i) => {
                observer.unobserve(target);
                target.style.setProperty('--reveal-delay', `${i * 90}ms`);
                target.classList.replace('reveal', 'reveal-in');
                target.querySelectorAll('.stat-value').forEach(countUp);
            });
        }, { rootMargin: '0px 0px -60px' });

        items.forEach((item) => {
            item.classList.add('reveal');
            item.addEventListener('animationend', (e) => {
                if (e.target === item) item.classList.remove('reveal-in');
            });
            observer.observe(item);
        });
    };

    // The radar chart is built at page load; replay its entrance when it is seen
    const initChartReplay = () => {
        const section = document.getElementById('skills');
        if (!section) return;

        new IntersectionObserver((entries, observer) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            observer.disconnect();
            const chart = window.Chart?.getChart('skillsRadarChart');
            if (chart) {
                chart.reset();
                chart.update();
            }
        }, { rootMargin: '0px 0px -30%' }).observe(section);
    };

    initScrollEffects();
    if (!reduceMotion) {
        initHeadline();
        initHeroNetwork();
        initPortraitTilt();
        initReveals();
        initChartReplay();
    }
})();
