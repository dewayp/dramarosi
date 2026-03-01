/**
 * player.js - Custom HTML5 Video Player Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    const playerOverlay = document.getElementById('player-overlay');
    const videoContainer = document.getElementById('video-container');
    const video = document.getElementById('custom-video');
    const controls = document.getElementById('player-controls');
    const spinner = document.getElementById('player-spinner');

    // Buttons
    const btnPlayPause = document.getElementById('btn-play-pause');
    const btnPlayPauseHuge = document.getElementById('btn-play-pause-huge');
    const btnClosePlayer = document.getElementById('btn-close-player');
    const btnFullscreen = document.getElementById('btn-fullscreen');
    const btnVol = document.getElementById('btn-vol');

    // Progress
    const progressBar = document.getElementById('progress-bar');
    const volSlider = document.getElementById('volume-slider');
    const timeCurrent = document.getElementById('current-time');
    const timeDuration = document.getElementById('duration-time');

    const titleEl = document.getElementById('player-title');
    const epCount = document.getElementById('player-episode-count');
    const epList = document.getElementById('player-episode-list');

    // New UI elements
    const btnResolution = document.getElementById('btn-resolution');
    const btnCc = document.getElementById('btn-cc');
    const nextEpHint = document.getElementById('player-next-ep-hint');
    const nextEpText = document.getElementById('next-ep-text');

    // Dynamic subtitle track
    let subTrack = document.createElement('track');
    subTrack.kind = 'subtitles';
    subTrack.label = 'Subtitle';
    subTrack.srclang = 'id';
    video.appendChild(subTrack);

    let hideControlsTimeout = null;
    let isPlaying = false;
    let isMuted = false;
    let lastVolume = 1;

    let currentContext = {
        showId: null,
        platform: null,
        episodeList: [], // Array of objects mapping eps
        currentIndex: 0,
        showInfo: {} // title, cover
    };

    // --- Control Visibility Logic ---
    function resetHideTimer() {
        controls.classList.remove('idle');
        document.body.style.cursor = 'default';
        clearTimeout(hideControlsTimeout);

        if (!video.paused) {
            hideControlsTimeout = setTimeout(() => {
                controls.classList.add('idle');
                if (document.fullscreenElement) {
                    document.body.style.cursor = 'none';
                }
            }, 3000); // Hide after 3 seconds of inactivity
        }
    }

    videoContainer.addEventListener('mousemove', resetHideTimer);
    videoContainer.addEventListener('touchstart', resetHideTimer);

    // Swipe / Scroll to Next Episode Logic
    let touchStartY = 0;
    let touchEndY = 0;

    videoContainer.addEventListener('touchstart', (e) => {
        touchStartY = e.changedTouches[0].screenY;
    }, { passive: false });

    videoContainer.addEventListener('touchend', (e) => {
        touchEndY = e.changedTouches[0].screenY;
        handleSwipe();
    }, { passive: false });

    videoContainer.addEventListener('wheel', (e) => {
        if (document.fullscreenElement || videoContainer.webkitDisplayingFullscreen) {
            e.preventDefault();
        }
        // Debounce wheel scroll
        if (videoContainer.dataset.isScrolling) return;
        videoContainer.dataset.isScrolling = true;
        setTimeout(() => videoContainer.dataset.isScrolling = '', 1000);

        if (e.deltaY > 50) {
            handleNextEpisodeSwipe(1); // Scroll down -> next
        } else if (e.deltaY < -50) {
            handleNextEpisodeSwipe(-1); // Scroll up -> prev
        }
    }, { passive: false });

    function handleSwipe() {
        const threshold = 100;
        if (touchStartY - touchEndY > threshold) {
            handleNextEpisodeSwipe(1); // Swipe Up -> Next
        } else if (touchEndY - touchStartY > threshold) {
            handleNextEpisodeSwipe(-1); // Swipe Down -> Prev
        }
    }

    function handleNextEpisodeSwipe(direction) {
        if (!document.fullscreenElement && !videoContainer.webkitDisplayingFullscreen) return; // Only in fullscreen
        let nextIndex = currentContext.currentIndex + direction;
        if (nextIndex >= 0 && nextIndex < currentContext.episodeList.length) {
            // Visual feedback
            videoContainer.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
            if (direction > 0) {
                videoContainer.style.transform = 'translateY(-100px)';
            } else {
                videoContainer.style.transform = 'translateY(100px)';
            }
            videoContainer.style.opacity = '0';

            setTimeout(() => {
                loadEpisode(nextIndex);
                videoContainer.style.transform = 'translateY(0)';
                videoContainer.style.opacity = '1';
                setTimeout(() => videoContainer.style.transition = '', 300);
            }, 300);
        }
    }
    videoContainer.addEventListener('click', (e) => {
        if (e.target === video || e.target === controls) {
            // Tap on video area toggles play/pause on mobile, but let's just show controls first
            if (controls.classList.contains('idle')) {
                resetHideTimer();
            } else {
                togglePlay();
            }
        }
    });

    controls.addEventListener('mouseenter', () => clearTimeout(hideControlsTimeout));
    controls.addEventListener('mouseleave', resetHideTimer);

    // --- Media Controls ---
    function togglePlay() {
        if (video.paused || video.ended) {
            video.play();
        } else {
            video.pause();
        }
        resetHideTimer();
    }

    btnPlayPause.onclick = togglePlay;
    btnPlayPauseHuge.onclick = togglePlay;

    video.addEventListener('play', () => {
        isPlaying = true;
        btnPlayPause.innerHTML = '<span class="material-icons-round">pause</span>';
        btnPlayPauseHuge.style.display = 'none';
        resetHideTimer();
    });

    video.addEventListener('pause', () => {
        isPlaying = false;
        btnPlayPause.innerHTML = '<span class="material-icons-round">play_arrow</span>';
        btnPlayPauseHuge.style.display = 'flex';
        controls.classList.remove('idle');
        clearTimeout(hideControlsTimeout);
    });

    // Handle buffing events
    video.addEventListener('waiting', () => {
        spinner.classList.remove('hidden');
    });
    video.addEventListener('playing', () => {
        spinner.classList.add('hidden');
    });
    // Can play event
    video.addEventListener('canplay', () => {
        spinner.classList.add('hidden');
    });

    // Format time (HH:MM:SS or MM:SS)
    function formatTime(seconds) {
        if (isNaN(seconds)) return "00:00";
        let date = new Date(null);
        date.setSeconds(seconds);
        let result = date.toISOString().substr(11, 8);
        return result.startsWith("00:") ? result.substr(3) : result;
    }

    video.addEventListener('timeupdate', () => {
        if (!video.duration) return;
        const progress = (video.currentTime / video.duration) * 100;
        progressBar.value = progress;
        timeCurrent.textContent = formatTime(video.currentTime);

        // Save history every 5 seconds or near end
        if (Math.floor(video.currentTime) % 5 === 0 && currentContext.showId) {
            saveProgress();
        }
    });

    video.addEventListener('loadedmetadata', () => {
        timeDuration.textContent = formatTime(video.duration);
        progressBar.value = 0;
    });

    // Scrubbing
    progressBar.addEventListener('input', (e) => {
        const manualChange = Number(e.target.value);
        video.currentTime = (video.duration / 100) * manualChange;
    });

    // Volume
    function updateVolUI() {
        if (video.muted || video.volume === 0) {
            btnVol.innerHTML = '<span class="material-icons-round">volume_off</span>';
            volSlider.value = 0;
        } else {
            // Icon logic based on level
            btnVol.innerHTML = video.volume > 0.5
                ? '<span class="material-icons-round">volume_up</span>'
                : '<span class="material-icons-round">volume_down</span>';
            volSlider.value = video.volume;
        }
    }

    btnVol.onclick = () => {
        if (video.muted || video.volume === 0) {
            video.muted = false;
            video.volume = lastVolume > 0 ? lastVolume : 1;
        } else {
            lastVolume = video.volume;
            video.muted = true;
            video.volume = 0;
        }
        updateVolUI();
    };

    volSlider.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        video.volume = val;
        video.muted = val === 0;
        lastVolume = val;
        updateVolUI();
    });

    // Fullscreen
    btnFullscreen.onclick = () => {
        // Toggle fullscreen on videoContainer or playerOverlay? Let's use playerOverlay so we don't lose episodes grid when exiting? No, videoContainer is perfect.
        if (!document.fullscreenElement) {
            if (videoContainer.requestFullscreen) {
                videoContainer.requestFullscreen();
            } else if (videoContainer.webkitRequestFullscreen) { // Safari
                videoContainer.webkitRequestFullscreen();
            } else if (videoContainer.msRequestFullscreen) { // IE11
                videoContainer.msRequestFullscreen();
            }
            btnFullscreen.innerHTML = '<span class="material-icons-round">fullscreen_exit</span>';
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            } else if (document.webkitExitFullscreen) { // Safari
                document.webkitExitFullscreen();
            } else if (document.msExitFullscreen) { // IE11
                document.msExitFullscreen();
            }
            btnFullscreen.innerHTML = '<span class="material-icons-round">fullscreen</span>';
        }
    };

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            btnFullscreen.innerHTML = '<span class="material-icons-round">fullscreen</span>';
            document.body.style.cursor = 'default';
        }
    });

    // --- Next Episode Auto-Play ---
    video.addEventListener('ended', () => {
        controls.classList.remove('idle');
        btnPlayPauseHuge.style.display = 'flex';

        // Auto play next
        if (currentContext.currentIndex < currentContext.episodeList.length - 1) {
            console.log("Auto-playing next episode!");
            loadEpisode(currentContext.currentIndex + 1);
        }
    });


    // --- Public API ---
    window.PlayerManager = {
        openPlayer: function (ctx) {

            playerOverlay.classList.add('active');

            // Set context
            currentContext = {
                showId: ctx.showId,
                platform: ctx.platform,
                episodeList: ctx.episodeList,
                showInfo: ctx.showInfo,
                currentIndex: ctx.startIndex
            };

            // Setup Details
            epCount.textContent = `${ctx.episodeList.length} Episode`;

            // Generate Episode Buttons Grid
            epList.innerHTML = '';
            ctx.episodeList.forEach((ep, index) => {
                let epNum = ep.number || ep.episode || ep.episodeNumber || ep.index || (index + 1);
                let btn = document.createElement('div');
                btn.className = 'ep-btn';
                btn.innerText = epNum;
                btn.onclick = () => loadEpisode(index);
                epList.appendChild(btn);
            });

            // Start first video
            loadEpisode(currentContext.currentIndex);
        }
    };

    // --- Subtitle Helper (SRT to VTT) ---
    async function fetchAndParseSrt(url) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error('Failed to fetch SRT');
            const srtText = await response.text();

            // Basic SRT to VTT conversion: standard replace commas with dots in timestamps
            let vttText = "WEBVTT\n\n" + srtText.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
            const blob = new Blob([vttText], { type: 'text/vtt' });
            return URL.createObjectURL(blob);
        } catch (err) {
            console.error('Subtitle parse error:', err);
            return null;
        }
    }

    let isCcEnabled = true; // default
    btnCc.onclick = () => {
        isCcEnabled = !isCcEnabled;
        updateCcBtn();
    };

    function updateCcBtn() {
        if (subTrack.src) {
            btnCc.classList.remove('hidden');
            if (isCcEnabled) {
                btnCc.style.background = 'rgba(255, 255, 255, 0.2)';
                video.textTracks[0].mode = 'showing';
            } else {
                btnCc.style.background = 'transparent';
                video.textTracks[0].mode = 'hidden';
            }
        } else {
            btnCc.classList.add('hidden');
        }
    }

    // --- Loader Logic ---
    async function loadEpisode(index) {
        if (index < 0 || index >= currentContext.episodeList.length) return;

        currentContext.currentIndex = index;
        const epData = currentContext.episodeList[index];
        let epNum = epData.number || epData.episode || epData.episodeNumber || (index + 1);

        // Update UI
        titleEl.textContent = `${currentContext.showInfo.title} - Eps ${epNum}`;
        spinner.classList.remove('hidden');
        btnPlayPauseHuge.style.display = 'none';

        // Next Ep Preview Update
        if (index < currentContext.episodeList.length - 1) {
            nextEpHint.style.display = 'flex';
            let nextEpData = currentContext.episodeList[index + 1];
            let nextEpNum = nextEpData.number || nextEpData.episode || nextEpData.episodeNumber || nextEpData.index || (index + 2);
            nextEpText.textContent = `Eps - ${nextEpNum}`;
        } else {
            nextEpHint.style.display = 'none';
        }

        // Reset sub & resolution
        subTrack.removeAttribute('src');
        updateCcBtn();
        btnResolution.classList.add('hidden');

        // Update active class on grid
        const allBtns = epList.querySelectorAll('.ep-btn');
        allBtns.forEach(b => b.classList.remove('active'));
        if (allBtns[index]) {
            allBtns[index].classList.add('active');
            // scroll grid to show active
            allBtns[index].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }

        // Setup clicking next hint
        nextEpHint.onclick = () => handleNextEpisodeSwipe(1);

        try {
            let streamUrl = '';

            // Try to extract URL directly from epData first
            if (epData.playVoucher) streamUrl = epData.playVoucher; // Netshort
            else if (epData.play_url && epData.play_url.url) streamUrl = epData.play_url.url; // Melolo
            else if (epData.play_urls && epData.play_urls.length > 0) streamUrl = epData.play_urls[epData.play_urls.length - 1].url; // Melolo array fallback
            else if (epData.raw && epData.raw.videoUrl) streamUrl = epData.raw.videoUrl; // Flickreels
            else if (currentContext.platform === 'freereels') {
                streamUrl = epData.external_audio_h264_m3u8 || epData.external_audio_h265_m3u8 || epData.video_url || epData.m3u8_url;
            }
            else if (epData.playUrl) streamUrl = epData.playUrl;
            else if (epData.videoUrl) streamUrl = epData.videoUrl;
            else if (epData.video_url) streamUrl = epData.video_url;
            else if (epData.url) streamUrl = epData.url;
            else if (epData.m3u8) streamUrl = epData.m3u8;
            else if (epData.src) streamUrl = epData.src;
            // Dramabox nested structure
            else if (epData.cdnList && epData.cdnList.length > 0) {
                let cdn = epData.cdnList.find(c => c.isDefault) || epData.cdnList[0];
                if (cdn && cdn.videoPathList && cdn.videoPathList.length > 0) {
                    streamUrl = cdn.videoPathList[0].videoPath;
                }
            }

            // Get streaming URL dynamically if not embedded
            if (!streamUrl) {
                // Find correct episode identifier for platforms that need API call
                let targetId = epData.id || epData.video_id || epData.videoId || epData.episodeId || epData.shortPlayId || epData.vid || epNum;

                const streamInfo = await window.ApiService.getEpisodeStream(
                    currentContext.platform,
                    currentContext.showId,
                    targetId
                );

                if (streamInfo) {
                    // Parse standard video URL out of different response formats
                    let dt = streamInfo.data || streamInfo.result || streamInfo;

                    // Specific Dramabox parsing for subtitles & resolution
                    if (currentContext.platform === 'dramabox' && dt.cdnList && dt.cdnList.length > 0) {
                        let cdn = dt.cdnList.find(c => c.isDefault) || dt.cdnList[0];
                        if (cdn && cdn.videoPathList && cdn.videoPathList.length > 0) {
                            // Pick highest resolution
                            cdn.videoPathList.sort((a, b) => b.resolution - a.resolution);
                            streamUrl = cdn.videoPathList[0].videoPath;
                            btnResolution.classList.remove('hidden');
                            btnResolution.textContent = cdn.videoPathList[0].resolution + 'p';
                        }
                        if (cdn && Array.isArray(cdn.subtitleList) && cdn.subtitleList.length > 0) {
                            // Try to find English or Indonesian subtitle, else take first
                            let sub = cdn.subtitleList.find(s => s.language === 'en' || s.language === 'id' || s.language === 'en-US' || s.language === 'ID') || cdn.subtitleList[0];
                            if (sub && sub.subtitleUrl) {
                                const vttUrl = await fetchAndParseSrt(sub.subtitleUrl);
                                if (vttUrl) {
                                    subTrack.src = vttUrl;
                                    updateCcBtn();
                                }
                            }
                        }
                    } else if (dt.videoList && Array.isArray(dt.videoList) && dt.videoList.length > 0) {
                        // Reelshort / specific arrays
                        streamUrl = dt.videoList[0].url || dt.videoList[0].playUrl;
                    } else if (streamInfo.episode && streamInfo.episode.videoUrl && typeof streamInfo.episode.videoUrl === 'object') {
                        // Shortmax format
                        let v = streamInfo.episode.videoUrl;
                        streamUrl = v.video_1080 || v.video_720 || v.video_480 || Object.values(v)[0] || '';
                    } else {
                        streamUrl = dt.url || dt.videoUrl || dt.src || dt.playUrl || dt.m3u8 || dt.playVoucher || dt.main_url || dt.backup_url || '';
                    }
                }
            }

            if (!streamUrl) {
                console.warn(`No direct stream URL returned for episode ${index}`);
                // fallback to a dummy video for demonstration if real is missing.
                streamUrl = 'https://www.w3schools.com/html/mov_bbb.mp4';
            }

            // Set source
            if (window.hlsInstance) {
                window.hlsInstance.destroy();
                window.hlsInstance = null;
            }

            const playVideo = () => {
                video.play().catch(e => {
                    console.error("Auto-play blocked or error: ", e);
                    controls.classList.remove('idle');
                    btnPlayPauseHuge.style.display = 'flex';
                    spinner.classList.add('hidden');
                });
            };

            if (streamUrl.includes('.m3u8') && window.Hls && Hls.isSupported()) {
                const hls = new Hls();
                window.hlsInstance = hls;
                hls.loadSource(streamUrl);
                hls.attachMedia(video);
                hls.on(Hls.Events.MANIFEST_PARSED, function () {
                    playVideo();
                });
                hls.on(Hls.Events.ERROR, function (event, data) {
                    if (data.fatal) {
                        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
                            hls.startLoad();
                        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                            hls.recoverMediaError();
                        } else {
                            hls.destroy();
                        }
                    }
                });
            } else {
                // native fallback for mp4 or Safari m3u8
                video.src = streamUrl;
                video.load();
                playVideo();
            }

            // Save state immediately
            saveProgress();

        } catch (e) {
            console.error("Failed to load episode stream:", e);
            spinner.classList.add('hidden');
            titleEl.textContent += " (Gagal memuat video)";
        }

    }

    // Save playing state to history
    function saveProgress() {
        if (!currentContext.showId) return;
        const epData = currentContext.episodeList[currentContext.currentIndex];
        window.StorageManager.saveHistory({
            id: currentContext.showId,
            platform: currentContext.platform,
            title: currentContext.showInfo.title,
            cover: currentContext.showInfo.cover,
            episodeNum: epData.number || epData.episode || epData.episodeNumber || (currentContext.currentIndex + 1),
            progress: video.currentTime,
            duration: video.duration
        });
    }

    // --- Close Player ---
    btnClosePlayer.onclick = () => {
        saveProgress();
        video.pause();
        video.removeAttribute('src'); // clear memory
        video.load();
        playerOverlay.classList.remove('active');

        // Auto pause on exit
        if (document.fullscreenElement) {
            document.exitFullscreen();
        }
    };
});
