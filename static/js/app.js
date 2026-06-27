// Global State
let releaseData = [];
let filteredData = [];
let currentFilterType = 'all';
let currentSearchQuery = '';

// DOM Elements
const btnRefresh = document.getElementById('btn-refresh');
const spinnerIcon = document.getElementById('spinner-icon');
const cacheIndicator = document.getElementById('cache-indicator');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const filterButtons = document.querySelectorAll('.filter-btn');
const updatesList = document.getElementById('updates-list');

// States
const loadingState = document.getElementById('loading-state');
const errorState = document.getElementById('error-state');
const errorMessage = document.getElementById('error-message');
const emptyState = document.getElementById('empty-state');
const btnRetry = document.getElementById('btn-retry');
const btnClearFilters = document.getElementById('btn-clear-filters');

// Stats Elements
const statTotalDays = document.getElementById('stat-total-days');
const statTotalUpdates = document.getElementById('stat-total-updates');
const countFeature = document.getElementById('count-feature');
const countAnnouncement = document.getElementById('count-announcement');
const countIssue = document.getElementById('count-issue');
const countDeprecation = document.getElementById('count-deprecation');
const progressFeature = document.querySelector('.bar-feature');
const progressAnnouncement = document.querySelector('.bar-announcement');
const progressIssue = document.querySelector('.bar-issue');
const progressDeprecation = document.querySelector('.bar-deprecation');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const btnCloseModal = document.getElementById('btn-close-modal');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const charProgressRing = document.getElementById('char-progress-ring');
const tweetPreviewSource = document.getElementById('tweet-preview-source');
const tweetPreviewLink = document.getElementById('tweet-preview-link');
const btnSendTweet = document.getElementById('btn-send-tweet');

// Character Limit configuration
const MAX_TWEET_CHARS = 280;
const RING_CIRCUMFERENCE = 2 * Math.PI * 10; // Radius = 10, Circumference ≈ 62.83

// Initialize Character Progress Ring
if (charProgressRing) {
    charProgressRing.style.strokeDasharray = `${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`;
    charProgressRing.style.strokeDashoffset = RING_CIRCUMFERENCE;
}

// Fetch Release Notes
async function fetchReleaseNotes(forceRefresh = false) {
    showState('loading');
    
    // Animate spinner
    spinnerIcon.classList.add('spinning');
    btnRefresh.disabled = true;
    
    try {
        const response = await fetch(`/api/release-notes?refresh=${forceRefresh}`);
        const result = await response.json();
        
        if (!response.ok || !result.success) {
            throw new Error(result.error || 'Server responded with an error');
        }
        
        releaseData = result.data || [];
        
        // Cache indicator toggle
        if (result.cached) {
            cacheIndicator.classList.remove('hidden');
        } else {
            cacheIndicator.classList.add('hidden');
        }
        
        calculateStats(releaseData);
        applyFiltersAndSearch();
        
    } catch (err) {
        console.error('Error fetching release notes:', err);
        errorMessage.textContent = err.message || 'Could not synchronise feed details.';
        showState('error');
    } finally {
        spinnerIcon.classList.remove('spinning');
        btnRefresh.disabled = false;
    }
}

// Calculate Feed Statistics
function calculateStats(data) {
    let totalDays = data.length;
    let totalUpdates = 0;
    
    let counts = {
        feature: 0,
        announcement: 0,
        issue: 0,
        deprecation: 0
    };
    
    data.forEach(entry => {
        if (entry.updates && entry.updates.length) {
            totalUpdates += entry.updates.length;
            entry.updates.forEach(update => {
                const type = update.type.toLowerCase();
                if (type.includes('feature')) counts.feature++;
                else if (type.includes('announcement')) counts.announcement++;
                else if (type.includes('issue')) counts.issue++;
                else if (type.includes('deprecat')) counts.deprecation++;
            });
        }
    });
    
    // Update labels
    statTotalDays.textContent = totalDays;
    statTotalUpdates.textContent = totalUpdates;
    countFeature.textContent = counts.feature;
    countAnnouncement.textContent = counts.announcement;
    countIssue.textContent = counts.issue;
    countDeprecation.textContent = counts.deprecation;
    
    // Update progress bars
    const maxVal = Math.max(counts.feature, counts.announcement, counts.issue, counts.deprecation, 1);
    progressFeature.style.width = `${(counts.feature / maxVal) * 100}%`;
    progressAnnouncement.style.width = `${(counts.announcement / maxVal) * 100}%`;
    progressIssue.style.width = `${(counts.issue / maxVal) * 100}%`;
    progressDeprecation.style.width = `${(counts.deprecation / maxVal) * 100}%`;
}

// Display/Hide Loading, Error, Empty, List states
function showState(state) {
    loadingState.classList.add('hidden');
    errorState.classList.add('hidden');
    emptyState.classList.add('hidden');
    updatesList.classList.add('hidden');
    
    if (state === 'loading') {
        loadingState.classList.remove('hidden');
    } else if (state === 'error') {
        errorState.classList.remove('hidden');
    } else if (state === 'empty') {
        emptyState.classList.remove('hidden');
    } else if (state === 'list') {
        updatesList.classList.remove('hidden');
    }
}

// Filter and Search Algorithm
function applyFiltersAndSearch() {
    filteredData = [];
    
    releaseData.forEach(entry => {
        // Clone updates array to filter it
        let matchedUpdates = [];
        
        if (entry.updates && entry.updates.length) {
            matchedUpdates = entry.updates.filter(update => {
                // 1. Filter Type Match
                let typeMatches = false;
                const type = update.type.toLowerCase();
                
                if (currentFilterType === 'all') {
                    typeMatches = true;
                } else if (currentFilterType === 'feature' && type.includes('feature')) {
                    typeMatches = true;
                } else if (currentFilterType === 'announcement' && type.includes('announcement')) {
                    typeMatches = true;
                } else if (currentFilterType === 'issue' && type.includes('issue')) {
                    typeMatches = true;
                } else if (currentFilterType === 'deprecation' && type.includes('deprecat')) {
                    typeMatches = true;
                }
                
                // 2. Search Text Match
                let searchMatches = false;
                const query = currentSearchQuery.trim().toLowerCase();
                if (!query) {
                    searchMatches = true;
                } else {
                    const textMatch = update.text.toLowerCase().includes(query);
                    const typeMatch = update.type.toLowerCase().includes(query);
                    const dateMatch = entry.date.toLowerCase().includes(query);
                    searchMatches = textMatch || typeMatch || dateMatch;
                }
                
                return typeMatches && searchMatches;
            });
        }
        
        // Only include entries that have matching sub-updates
        if (matchedUpdates.length > 0) {
            filteredData.push({
                ...entry,
                updates: matchedUpdates
            });
        }
    });
    
    renderUpdates();
}

// Render Release Notes cards
function renderUpdates() {
    updatesList.innerHTML = '';
    
    if (filteredData.length === 0) {
        showState('empty');
        return;
    }
    
    showState('list');
    
    filteredData.forEach(entry => {
        const dateGroup = document.createElement('div');
        dateGroup.className = 'date-group';
        
        // Header for the date
        const dateHeader = document.createElement('div');
        dateHeader.className = 'date-header';
        
        const dateTitle = document.createElement('span');
        dateTitle.className = 'date-title';
        dateTitle.textContent = entry.date;
        
        const dateLine = document.createElement('div');
        dateLine.className = 'date-line';
        
        const dateDocLink = document.createElement('a');
        dateDocLink.className = 'date-doc-link';
        dateDocLink.href = entry.link;
        dateDocLink.target = '_blank';
        dateDocLink.rel = 'noopener noreferrer';
        dateDocLink.innerHTML = `<i data-lucide="external-link" class="icon-xs"></i> Source`;
        
        dateHeader.appendChild(dateTitle);
        dateHeader.appendChild(dateLine);
        dateHeader.appendChild(dateDocLink);
        dateGroup.appendChild(dateHeader);
        
        // Cards for individual updates inside the entry
        entry.updates.forEach(update => {
            const card = document.createElement('article');
            
            // Map types to classes
            const typeLower = update.type.toLowerCase();
            let cardClass = 'type-general';
            if (typeLower.includes('feature')) cardClass = 'type-feature';
            else if (typeLower.includes('announcement')) cardClass = 'type-announcement';
            else if (typeLower.includes('issue')) cardClass = 'type-issue';
            else if (typeLower.includes('deprecat')) cardClass = 'type-deprecation';
            
            card.className = `update-card glass-card ${cardClass}`;
            card.id = `card-${update.id}`;
            
            // Card Header
            const cardHeader = document.createElement('div');
            cardHeader.className = 'update-card-header';
            
            const tag = document.createElement('span');
            tag.className = 'update-type-tag';
            tag.textContent = update.type;
            
            const cardActions = document.createElement('div');
            cardActions.className = 'card-actions';
            
            const btnTweet = document.createElement('button');
            btnTweet.className = 'btn-card-tweet';
            btnTweet.innerHTML = `<i data-lucide="twitter"></i> Tweet`;
            btnTweet.addEventListener('click', () => openTweetModal(entry, update));
            
            cardActions.appendChild(btnTweet);
            cardHeader.appendChild(tag);
            cardHeader.appendChild(cardActions);
            
            // Card Body
            const cardBody = document.createElement('div');
            cardBody.className = 'update-card-body';
            cardBody.innerHTML = update.html;
            
            card.appendChild(cardHeader);
            card.appendChild(cardBody);
            dateGroup.appendChild(card);
        });
        
        updatesList.appendChild(dateGroup);
    });
    
    // Re-trigger icon rendering
    lucide.createIcons();
}

// Open Tweet Composer Modal
function openTweetModal(entry, update) {
    const rawText = update.text;
    const cleanText = rawText.replace(/\s+/g, ' ').trim();
    
    // Format a beautiful tweet draft
    const prefix = `🚀 [BigQuery] ${update.type}: `;
    const link = `\n\nDocs: ${entry.link}`;
    const hashtags = `\n#BigQuery #GCP`;
    
    // Calculate remaining character count for the update description
    const decorationsLength = prefix.length + link.length + hashtags.length;
    const availableTextLen = MAX_TWEET_CHARS - decorationsLength;
    
    let snippet = cleanText;
    if (snippet.length > availableTextLen) {
        snippet = snippet.substring(0, availableTextLen - 3) + '...';
    }
    
    const initialTweet = `${prefix}${snippet}${link}${hashtags}`;
    
    // Set UI elements
    tweetTextarea.value = initialTweet;
    tweetPreviewSource.textContent = cleanText;
    tweetPreviewLink.href = entry.link;
    
    updateCharCount();
    
    // Show Modal
    tweetModal.classList.remove('hidden');
    tweetTextarea.focus();
}

// Close Modal
function closeTweetModal() {
    tweetModal.classList.add('hidden');
}

// Update Character Count logic
function updateCharCount() {
    const currentLength = tweetTextarea.value.length;
    const remaining = MAX_TWEET_CHARS - currentLength;
    
    charCounter.textContent = remaining;
    
    // Update progress ring
    const percentage = Math.min(currentLength / MAX_TWEET_CHARS, 1);
    const offset = RING_CIRCUMFERENCE - (percentage * RING_CIRCUMFERENCE);
    charProgressRing.style.strokeDashoffset = offset;
    
    // Color coding indicators based on characters left
    if (remaining < 0) {
        charProgressRing.style.stroke = 'var(--color-issue)';
        charCounter.style.color = 'var(--color-issue)';
        btnSendTweet.disabled = true;
    } else if (remaining < 20) {
        charProgressRing.style.stroke = 'var(--color-announcement)';
        charCounter.style.color = 'var(--color-announcement)';
        btnSendTweet.disabled = false;
    } else {
        charProgressRing.style.stroke = 'var(--accent-cyan)';
        charCounter.style.color = 'var(--text-secondary)';
        btnSendTweet.disabled = false;
    }
}

// Event Listeners Setup
function setupEventListeners() {
    // Refresh feed clicks
    btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
    btnRetry.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search updates
    searchInput.addEventListener('input', (e) => {
        currentSearchQuery = e.target.value;
        if (currentSearchQuery.length > 0) {
            clearSearchBtn.classList.remove('hidden');
        } else {
            clearSearchBtn.classList.add('hidden');
        }
        applyFiltersAndSearch();
    });
    
    // Clear search
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        currentSearchQuery = '';
        clearSearchBtn.classList.add('hidden');
        applyFiltersAndSearch();
    });
    
    // Filter click handlers
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilterType = btn.dataset.filter;
            applyFiltersAndSearch();
        });
    });
    
    // Reset filters
    btnClearFilters.addEventListener('click', () => {
        searchInput.value = '';
        currentSearchQuery = '';
        clearSearchBtn.classList.add('hidden');
        
        filterButtons.forEach(btn => {
            if (btn.dataset.filter === 'all') btn.classList.add('active');
            else btn.classList.remove('active');
        });
        currentFilterType = 'all';
        applyFiltersAndSearch();
    });
    
    // Modal events
    btnCloseModal.addEventListener('click', closeTweetModal);
    
    // Click outside modal content to close
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });
    
    // Keypress esc to close modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !tweetModal.classList.contains('hidden')) {
            closeTweetModal();
        }
    });
    
    // Monitor tweet text changes
    tweetTextarea.addEventListener('input', updateCharCount);
    
    // Web Intent Twitter trigger
    btnSendTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (text.length > MAX_TWEET_CHARS) return;
        
        const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(intentUrl, '_blank', 'noopener,noreferrer');
        closeTweetModal();
    });
}

// Page Bootstrap
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchReleaseNotes(false);
});
