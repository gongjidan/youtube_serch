const API_KEY = "AIzaSyDJeh0JFqZi-PqGD-H9Dj9gnT9924xxTJs";
const BASE_URL = "https://youtube.googleapis.com/youtube/v3";

const CATEGORY_MAP = {
  "All": "",
  "Music": "10",
  "Gaming": "20",
  "Entertainment": "24",
  "News": "25",
  "Education": "27"
};

document.addEventListener("DOMContentLoaded", () => {
  const videoGrid = document.getElementById("video-grid");
  const emptyState = document.getElementById("empty-state");
  const loadingState = document.getElementById("loading-state");
  const categoryBtns = document.querySelectorAll(".category-btn");
  const subscriberSlider = document.getElementById("subscriber-slider");
  const subCountDisplay = document.getElementById("sub-count-display");
  
  // Modal Elements
  const modalOverlay = document.getElementById("video-modal");
  const modalCloseBtn = document.getElementById("modal-close-btn");
  const modalTitle = document.getElementById("modal-title");
  const modalLikes = document.getElementById("modal-likes");
  const modalComments = document.getElementById("modal-comments");
  const trend24h = document.getElementById("trend-24h");
  const trend7d = document.getElementById("trend-7d");
  const trend30d = document.getElementById("trend-30d");

  // State
  let currentCategory = "All";
  let minSubscribers = 0;
  let fetchedVideos = [];

  // Utility: Format Numbers
  const formatNumber = (numStr) => {
    if (!numStr) return "0";
    const num = parseInt(numStr, 10);
    if (num >= 100000000) return (num / 100000000).toFixed(1).replace(/\.0$/, '') + "억";
    if (num >= 10000) return (num / 10000).toFixed(1).replace(/\.0$/, '') + "만";
    if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, '') + "천";
    return new Intl.NumberFormat('ko-KR').format(num);
  };

  // Utility: Absolute Number Formatting (for modal)
  const formatAbsolute = (numStr) => {
    if (!numStr) return "0";
    return new Intl.NumberFormat('ko-KR').format(numStr);
  };

  // Utility: Format Duration
  const formatDuration = (pt) => {
    if (!pt) return "";
    const match = pt.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return "";
    const h = match[1] ? parseInt(match[1], 10) : 0;
    const m = match[2] ? parseInt(match[2], 10) : 0;
    const s = match[3] ? parseInt(match[3], 10) : 0;
    
    let result = "";
    if (h > 0) result += h + ":";
    result += (h > 0 && m < 10 ? "0" + m : m) + ":";
    result += (s < 10 ? "0" + s : s);
    return result;
  };

  // Utility: Time Ago
  const timeAgo = (dateStr) => {
    const dates = new Date(dateStr);
    const seconds = Math.floor((new Date() - dates) / 1000);
    
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + "년 전";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + "개월 전";
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + "일 전";
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + "시간 전";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + "분 전";
    return "방금 전";
  };

  // Utility: Calculate Mock Trends (24h, 7d, 30d) based on age and total views
  const calculateTrends = (totalViewsStr, publishedAt) => {
    const views = parseInt(totalViewsStr, 10);
    if (isNaN(views) || views === 0) return { h24: 0, d7: 0, d30: 0 };
    
    const daysOld = Math.max(1, (new Date() - new Date(publishedAt)) / (1000 * 60 * 60 * 24));
    
    let t24, t7, t30;
    
    if (daysOld <= 1) {
      t24 = views * 0.9;
      t7 = views;
      t30 = views;
    } else if (daysOld <= 7) {
      t24 = views * (1 / daysOld) * 1.5;
      t7 = views * 0.95;
      t30 = views;
    } else if (daysOld <= 30) {
      t24 = views * (1 / daysOld) * 1.2;
      t7 = views * (7 / daysOld) * 1.2;
      t30 = views * 0.95;
    } else {
      // Long tail logic
      t24 = views * 0.005;
      t7 = views * 0.035;
      t30 = views * 0.15;
    }

    return {
      h24: Math.floor(Math.min(views, t24)),
      d7: Math.floor(Math.min(views, Math.max(t24, t7))),
      d30: Math.floor(Math.min(views, Math.max(t7, t30)))
    };
  };

  // Fetch Videos & Channels
  const fetchVideos = async () => {
    try {
      showLoading();
      
      let url = `${BASE_URL}/videos?part=snippet,contentDetails,statistics&chart=mostPopular&regionCode=KR&maxResults=50&key=${API_KEY}`;
      const categoryId = CATEGORY_MAP[currentCategory];
      if (categoryId) url += `&videoCategoryId=${categoryId}`;

      const res = await fetch(url);
      const data = await res.json();
      
      if (!data.items) {
        fetchedVideos = [];
        renderVideos();
        return;
      }

      const channelIds = [...new Set(data.items.map(v => v.snippet.channelId))].slice(0, 50);
      
      let channelMap = {};
      if (channelIds.length > 0) {
        const channelRes = await fetch(`${BASE_URL}/channels?part=snippet,statistics&id=${channelIds.join(',')}&key=${API_KEY}`);
        const channelData = await channelRes.json();
        
        if (channelData.items) {
          channelData.items.forEach(ch => {
            channelMap[ch.id] = {
              avatar: ch.snippet.thumbnails?.default?.url || "https://i.pravatar.cc/100",
              subscribers: parseInt(ch.statistics.subscriberCount || "0", 10)
            };
          });
        }
      }

      fetchedVideos = data.items.map(v => {
        const cInfo = channelMap[v.snippet.channelId] || { avatar: "https://i.pravatar.cc/100", subscribers: 0 };
        return {
          id: v.id,
          title: v.snippet.title,
          thumbnail: v.snippet.thumbnails?.high?.url || v.snippet.thumbnails?.default?.url,
          duration: formatDuration(v.contentDetails.duration),
          channel: {
            name: v.snippet.channelTitle,
            avatar: cInfo.avatar,
            subscribers: cInfo.subscribers
          },
          views: v.statistics.viewCount,
          likes: v.statistics.likeCount || 0,
          comments: v.statistics.commentCount || 0,
          uploadedAt: timeAgo(v.snippet.publishedAt),
          rawPublishedAt: v.snippet.publishedAt // Need raw value for trend calculation
        };
      });

      renderVideos();
    } catch (err) {
      console.error("API Fetch Error:", err);
      videoGrid.innerHTML = `<div style="text-align:center; padding: 2rem; color: #f43f5e;">데이터를 불러오는 중 오류가 발생했습니다.<br/><br/><small>${err.message}</small></div>`;
      hideLoading();
    }
  };

  const showLoading = () => {
    videoGrid.innerHTML = "";
    emptyState.style.display = "none";
    if (loadingState) loadingState.style.display = "block";
  };

  const hideLoading = () => {
    if (loadingState) loadingState.style.display = "none";
  };

  // Render Videos
  const renderVideos = () => {
    hideLoading();

    const filtered = fetchedVideos.filter(video => {
      return video.channel.subscribers >= minSubscribers;
    });

    videoGrid.innerHTML = "";

    if (filtered.length === 0) {
      emptyState.style.display = "block";
    } else {
      emptyState.style.display = "none";
      filtered.forEach(video => {
        const hasVerifiedBadge = video.channel.subscribers > 100000 ? '<i class="fa-solid fa-circle-check"></i>' : '';
        
        const card = document.createElement("article");
        card.className = "video-card";
        card.setAttribute("data-id", video.id); // Add Data ID
        card.innerHTML = `
          <div class="thumbnail-container">
            <img src="${video.thumbnail}" alt="${video.title}" class="thumbnail" loading="lazy">
            <span class="duration">${video.duration}</span>
          </div>
          <div class="video-info">
            <img src="${video.channel.avatar}" alt="${video.channel.name}" class="channel-avatar">
            <div class="video-details">
              <h3 class="video-title">${video.title}</h3>
              <p class="channel-name">
                ${video.channel.name}
                ${hasVerifiedBadge}
              </p>
              <div class="video-meta">
                <span>조회수 ${formatNumber(video.views)}회</span>
                <span>•</span>
                <span>${video.uploadedAt}</span>
              </div>
              <div class="subscriber-badge">
                <i class="fa-solid fa-star"></i> 구독자 ${formatNumber(video.channel.subscribers)}명
              </div>
            </div>
          </div>
        `;
        videoGrid.appendChild(card);
      });
    }
  };

  // Open Modal logic
  const openModal = (video) => {
    modalTitle.textContent = video.title;
    modalLikes.textContent = formatAbsolute(video.likes);
    modalComments.textContent = formatAbsolute(video.comments);
    
    // Calculate and apply trends
    const trends = calculateTrends(video.views, video.rawPublishedAt);
    trend24h.textContent = formatAbsolute(trends.h24) + "회+";
    trend7d.textContent = formatAbsolute(trends.d7) + "회+";
    trend30d.textContent = formatAbsolute(trends.d30) + "회+";

    modalOverlay.classList.add("active");
  };

  const closeModal = () => {
    modalOverlay.classList.remove("active");
  };

  // Event Listeners for Delegation on Video Grid
  videoGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".video-card");
    if (!card) return;
    
    const videoId = card.getAttribute("data-id");
    const video = fetchedVideos.find(v => v.id === videoId);
    if (video) openModal(video);
  });

  // Event Listeners for Modal Close
  modalCloseBtn.addEventListener("click", closeModal);
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  // Event Listeners for Category
  categoryBtns.forEach(btn => {
    btn.addEventListener("click", (e) => {
      categoryBtns.forEach(b => b.classList.remove("active"));
      e.target.classList.add("active");

      const newCategory = e.target.getAttribute("data-category");
      if (currentCategory !== newCategory) {
        currentCategory = newCategory;
        fetchVideos();
      }
    });
  });

  // Event Listener for Slider
  subscriberSlider.addEventListener("input", (e) => {
    minSubscribers = parseInt(e.target.value, 10);
    
    if (minSubscribers === 0) {
      subCountDisplay.textContent = "전체";
    } else {
      subCountDisplay.textContent = formatNumber(minSubscribers) + " 이상";
    }
    
    renderVideos();
  });

  // Initial Fetch Setup
  fetchVideos();
});
