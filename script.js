document.addEventListener('DOMContentLoaded', function() {

    // --- Live Age Counter ---
    const birthDate = new Date('2006-08-14T00:00:00');
    const countdownElement = document.getElementById('countdown');

    function updateAge() {
        const now = new Date();

        let years = now.getFullYear() - birthDate.getFullYear();
        let months = now.getMonth() - birthDate.getMonth();
        let days = now.getDate() - birthDate.getDate();
        let hours = now.getHours() - birthDate.getHours();
        let minutes = now.getMinutes() - birthDate.getMinutes();
        let seconds = now.getSeconds() - birthDate.getSeconds();

        if (seconds < 0) { seconds += 60; minutes--; }
        if (minutes < 0) { minutes += 60; hours--; }
        if (hours < 0) { hours += 24; days--; }
        if (days < 0) {
            const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
            days += prevMonth.getDate();
            months--;
        }
        if (months < 0) { months += 12; years--; }

        countdownElement.innerHTML = `${years}y ${months}m ${days}d <br> ${hours}h ${minutes}m ${seconds}s`;
    }
    setInterval(updateAge, 1000);
    updateAge();

    // --- Initialize AOS (Animate on Scroll) ---
    AOS.init({
        duration: 800,
        once: true,
    });

    // --- Initialize LightGallery ---
    lightGallery(document.getElementById('lightgallery'), {
        speed: 500,
        download: false
    });

    // --- Hall of Fame Scroller ---
    const scroller = document.getElementById('hall-of-fame-scroller');
    const scrollLeftBtn = document.getElementById('scroll-left-btn');
    const scrollRightBtn = document.getElementById('scroll-right-btn');
    if (scroller && scrollLeftBtn && scrollRightBtn) {
        const card = scroller.querySelector('.snap-center');
        const cardWidth = card.offsetWidth + parseInt(getComputedStyle(card.parentElement).gap);

        scrollRightBtn.addEventListener('click', () => {
            scroller.scrollBy({ left: cardWidth, behavior: 'smooth' });
        });
        scrollLeftBtn.addEventListener('click', () => {
            scroller.scrollBy({ left: -cardWidth, behavior: 'smooth' });
        });
    }

    // --- Video Uploader ---
    const videoUploadInput = document.getElementById('video-upload');
    const videoPlayer = document.getElementById('video-player');
    const videoUploadLabel = document.getElementById('video-upload-label');

    if(videoUploadInput && videoPlayer && videoUploadLabel) {
        videoUploadLabel.addEventListener('click', () => {
            videoUploadInput.click();
        });

        videoUploadInput.addEventListener('change', (event) => {
            const file = event.target.files[0];
            if (file) {
                const videoURL = URL.createObjectURL(file);
                videoPlayer.src = videoURL;
                videoPlayer.classList.remove('hidden');
                videoUploadLabel.classList.add('hidden');
                videoPlayer.play();
            }
        });
    }



    // =====================================================
    // Favourite song: starts on tap, keeps playing while exploring
    // =====================================================
    const music = document.getElementById('bg-music');
    const musicBtns = document.querySelectorAll('[data-music-toggle]');
    const MUSIC_VOLUME = 0.6;
    let fadeTimer = null;
    let resumeMusicAfterVoice = false;

    function fadeTo(target, ms, done) {
        clearInterval(fadeTimer);
        const steps = 10;
        const start = music.volume;
        let i = 0;
        fadeTimer = setInterval(() => {
            i++;
            music.volume = Math.min(1, Math.max(0, start + (target - start) * (i / steps)));
            if (i >= steps) {
                clearInterval(fadeTimer);
                if (done) done();
            }
        }, (ms || 400) / steps);
    }

    function setMusicUI(playing, errorText) {
        musicBtns.forEach((btn) => {
            btn.classList.toggle('is-playing', playing);
            btn.setAttribute('aria-pressed', String(playing));
            btn.setAttribute('aria-label', playing ? 'Pause favourite song' : 'Play favourite song');
            const label = btn.querySelector('.music-label');
            if (label) label.textContent = errorText || (playing ? 'Pause song' : 'Play our song');
        });
    }

    function playMusic() {
        music.volume = 0;
        music.play().then(() => {
            setMusicUI(true);
            fadeTo(MUSIC_VOLUME, 600);
        }).catch(() => setMusicUI(false, 'Song not found'));
    }

    function pauseMusic() {
        setMusicUI(false);
        fadeTo(0, 300, () => music.pause());
    }

    if (music) {
        musicBtns.forEach((btn) => {
            btn.addEventListener('click', () => (music.paused ? playMusic() : pauseMusic()));
        });
        music.addEventListener('error', () => setMusicUI(false, 'Song not found'));
    }

    // Floating song button only shows once the hero has scrolled out of view
    const floatBtn = document.querySelector('.music-float');
    const heroEl = document.querySelector('header');
    if (floatBtn && heroEl && 'IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            floatBtn.classList.toggle('is-visible', !entry.isIntersecting);
        }, { threshold: 0.15 }).observe(heroEl);
    } else if (floatBtn) {
        floatBtn.classList.add('is-visible');
    }

    // =====================================================
    // Voice message page (#voice) with reactive audio bars
    // =====================================================
    const voicePage = document.getElementById('voice-page');
    const voice = document.getElementById('voice-audio');
    const canvas2 = document.getElementById('voice-canvas');
    const voiceBtn = document.getElementById('voice-play-btn');
    const iconPlay = document.getElementById('voice-icon-play');
    const iconPause = document.getElementById('voice-icon-pause');
    const progress = document.getElementById('voice-progress');
    const fill = document.getElementById('voice-progress-fill');
    const curEl = document.getElementById('voice-current');
    const durEl = document.getElementById('voice-duration');
    const voiceError = document.getElementById('voice-error');
    const backBtn = document.getElementById('voice-back');

    if (voicePage && voice && canvas2) {
        const vctx = canvas2.getContext('2d');
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // --- Web Audio analyser (feeds the bars) ---
        let audioCtx = null, analyser = null, freqData = null;
        // Opening the page straight from disk (file://) makes browsers return silent
        // analyser data, so we use a simulated animation there instead.
        let useFallback = location.protocol === 'file:';
        let flatFrames = 0;

        function ensureAnalyser() {
            if (audioCtx || useFallback) return;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) { useFallback = true; return; }
            try {
                audioCtx = new AC();
                const src = audioCtx.createMediaElementSource(voice);
                analyser = audioCtx.createAnalyser();
                analyser.fftSize = 1024;
                analyser.smoothingTimeConstant = 0.8;
                src.connect(analyser);
                analyser.connect(audioCtx.destination);
                freqData = new Uint8Array(analyser.frequencyBinCount);
            } catch (e) {
                audioCtx = null; analyser = null; useFallback = true;
            }
        }

        // --- Bars ---
        const BAR_COUNT = 48;
        const HALF = BAR_COUNT / 2;
        const levels = new Array(HALF).fill(0);
        // Map each bar (centre = low frequencies) to an FFT bin in the speech range
        const bins = Array.from({ length: HALF }, (_, k) => 1 + Math.floor(Math.pow(k / (HALF - 1), 1.5) * 100));
        let rafId = null;
        let pageOpen = false;

        function draw(now) {
            const w = canvas2.clientWidth, h = canvas2.clientHeight;
            const dpr = window.devicePixelRatio || 1;
            if (canvas2.width !== Math.round(w * dpr) || canvas2.height !== Math.round(h * dpr)) {
                canvas2.width = Math.round(w * dpr);
                canvas2.height = Math.round(h * dpr);
            }
            vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            vctx.clearRect(0, 0, w, h);

            const playing = !voice.paused && !voice.ended;
            let live = false;
            if (playing && analyser && !useFallback) {
                analyser.getByteFrequencyData(freqData);
                let sum = 0;
                for (let i = 0; i < freqData.length; i++) sum += freqData[i];
                flatFrames = sum === 0 ? flatFrames + 1 : 0;
                if (flatFrames > 180) useFallback = true; // ~3s of pure zeros: analyser isn't getting data
                live = !useFallback;
            }

            for (let k = 0; k < HALF; k++) {
                let target;
                if (live) {
                    target = Math.min(1, Math.pow(freqData[bins[k]] / 255, 1.25) * 1.25);
                } else if (playing) {
                    target = 0.18 + 0.55 * Math.abs(Math.sin(now / 170 + k * 0.65)) * Math.abs(Math.sin(now / 410 + k * 0.23));
                } else {
                    target = reduceMotion ? 0.05 : 0.05 + 0.03 * Math.sin(now / 700 + k * 0.5);
                }
                levels[k] += (target - levels[k]) * (target > levels[k] ? 0.4 : 0.12);
            }

            const gap = w < 420 ? 4 : 6;
            const barW = Math.max(3, (w - gap * (BAR_COUNT - 1)) / BAR_COUNT);
            const grad = vctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, '#FFB7C5');
            grad.addColorStop(0.5, '#ff7a9c');
            grad.addColorStop(1, '#FFB7C5');
            vctx.strokeStyle = grad;
            vctx.lineWidth = barW;
            vctx.lineCap = 'round';
            const cy = h / 2;
            for (let i = 0; i < BAR_COUNT; i++) {
                const k = Math.floor(Math.abs(i - (BAR_COUNT - 1) / 2)); // 0 at the centre
                const bh = Math.max(barW, levels[k] * h);
                const x = i * (barW + gap) + barW / 2;
                const half = (bh - barW) / 2;
                vctx.beginPath();
                vctx.moveTo(x, cy - half);
                vctx.lineTo(x, cy + half);
                vctx.stroke();
            }

            rafId = pageOpen ? requestAnimationFrame(draw) : null;
        }

        function startDrawing() {
            if (!rafId) rafId = requestAnimationFrame(draw);
        }

        // --- Player UI ---
        const fmt = (t) => {
            if (!isFinite(t)) return '0:00';
            return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
        };
        const setVoiceUI = (playing) => {
            iconPlay.classList.toggle('hidden', playing);
            iconPause.classList.toggle('hidden', !playing);
            voiceBtn.setAttribute('aria-label', playing ? 'Pause voice message' : 'Play voice message');
        };

        voice.addEventListener('loadedmetadata', () => { durEl.textContent = fmt(voice.duration); });
        voice.addEventListener('error', () => voiceError.classList.remove('hidden'));
        voice.addEventListener('timeupdate', () => {
            const pct = voice.duration ? (voice.currentTime / voice.duration) * 100 : 0;
            fill.style.width = pct + '%';
            progress.setAttribute('aria-valuenow', Math.round(pct));
            curEl.textContent = fmt(voice.currentTime);
        });

        // Song steps aside while the voice message plays, and comes back after
        function restoreMusic() {
            if (resumeMusicAfterVoice) {
                resumeMusicAfterVoice = false;
                if (music) playMusic();
            }
        }
        voice.addEventListener('play', () => {
            setVoiceUI(true);
            if (music && !music.paused) {
                resumeMusicAfterVoice = true;
                pauseMusic();
            }
        });
        voice.addEventListener('pause', () => { setVoiceUI(false); restoreMusic(); });
        voice.addEventListener('ended', () => { setVoiceUI(false); restoreMusic(); });

        voiceBtn.addEventListener('click', () => {
            if (voice.paused) {
                ensureAnalyser();
                if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
                voice.play().catch(() => voiceError.classList.remove('hidden'));
            } else {
                voice.pause();
            }
        });

        progress.addEventListener('click', (e) => {
            if (!voice.duration) return;
            const rect = progress.getBoundingClientRect();
            voice.currentTime = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * voice.duration;
        });
        progress.addEventListener('keydown', (e) => {
            if (!voice.duration) return;
            if (e.key === 'ArrowRight') voice.currentTime = Math.min(voice.duration, voice.currentTime + 5);
            if (e.key === 'ArrowLeft') voice.currentTime = Math.max(0, voice.currentTime - 5);
        });

        // --- Hash routing: #voice opens the page, anything else closes it ---
        let cameFromMain = false;
        function route() {
            const open = location.hash === '#voice';
            if (open === pageOpen) return;
            pageOpen = open;
            voicePage.classList.toggle('is-open', open);
            voicePage.setAttribute('aria-hidden', String(!open));
            document.body.classList.toggle('no-scroll', open);
            if (open) {
                startDrawing();
                backBtn.focus({ preventScroll: true });
            } else {
                voice.pause();
            }
        }
        function closeVoicePage() {
            if (cameFromMain) {
                history.back();
            } else {
                history.replaceState(null, '', location.pathname + location.search);
                route();
            }
        }
        window.addEventListener('hashchange', () => {
            if (location.hash === '#voice') cameFromMain = true;
            route();
        });
        backBtn.addEventListener('click', closeVoicePage);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && pageOpen) closeVoicePage();
        });
        route();
    }

    // --- Sakura Petal Animation ---
    const canvas = document.getElementById('sakura-canvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        let petals = [];
        const numPetals = 50;

        function resizeCanvas() {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        function Petal() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height * 2 - canvas.height;
            this.w = 25 + Math.random() * 15;
            this.h = 20 + Math.random() * 10;
            this.opacity = this.w / 40;
            this.flip = Math.random();
            this.xSpeed = 1.5 + Math.random() * 2;
            this.ySpeed = 1 + Math.random() * 1;
            this.flipSpeed = Math.random() * 0.03;
        }

        Petal.prototype.draw = function() {
            if (this.y > canvas.height || this.x > canvas.width) {
                this.x = -this.w;
                this.y = Math.random() * canvas.height * 2 - canvas.height;
                this.xSpeed = 1.5 + Math.random() * 2;
                this.ySpeed = 1 + Math.random() * 1;
                this.flip = Math.random();
            }
            ctx.globalAlpha = this.opacity;
            ctx.beginPath();
            ctx.moveTo(this.x, this.y);
            ctx.bezierCurveTo(this.x + this.w / 2, this.y - this.h / 2, this.x + this.w, this.y, this.x + this.w / 2, this.y + this.h / 2);
            ctx.bezierCurveTo(this.x, this.y + this.h, this.x - this.w / 2, this.y, this.x, this.y);
            ctx.closePath();
            ctx.fillStyle = '#FFB7C5';
            ctx.fill();
        }

        Petal.prototype.update = function() {
            this.x += this.xSpeed;
            this.y += this.ySpeed;
            this.flip += this.flipSpeed;
            this.draw();
        }

        function createPetals() {
            petals = [];
            for (let i = 0; i < numPetals; i++) {
                petals.push(new Petal());
            }
        }

        function animate() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            petals.forEach(petal => {
                petal.update();
            });
            requestAnimationFrame(animate);
        }

        createPetals();
        animate();
    }
});

