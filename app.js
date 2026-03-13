/* ================================
   Iccham - Core Logic
   ================================ */

let currentUser = null; // { email, name, age, gender, bio, photo }
const DB_USERS_KEY = 'iccham_users';
const DB_CURRENT_USER_KEY = 'iccham_current_user';
const DB_COMMENTS_KEY = 'iccham_comments';
const DB_MATCHES_KEY = 'iccham_matches'; // stores state: { [userEmail]: { [targetName]: 'requested' | 'matched' } }
const DB_CHATS_KEY = 'iccham_chats';
const DB_LIKES_KEY = 'iccham_likes';     // stores state: { [targetId]: [likerEmail_1, likerEmail_2] }
const DB_BLOCKS_KEY = 'iccham_blocks';   // stores state: { [userEmail]: [blockedUserId_1, blockedUserId_2] }
const DB_CALLS_KEY = 'iccham_calls';     // stores active cross-tab calls

// === Cloud Sync via Socket.IO ===
let socket = null;
let isDbInitialized = false;

if (typeof io !== 'undefined') {
    socket = io();

    // 1. Initial Load of all DB keys from Cloud
    socket.on('db_init', (serverDb) => {
        Object.keys(serverDb).forEach(key => {
            if (serverDb[key] && serverDb[key] !== '{}') {
                localStorage.setItem(key, serverDb[key]);
                
                // Trigger our usual local storage handler manually
                window.dispatchEvent(new StorageEvent('storage', {
                    key: key,
                    newValue: serverDb[key]
                }));
            }
        });
        isDbInitialized = true;
        console.log("Database initialized from server!");
        
        // Render UI if needed after fetch
        if (currentUser) {
            renderProfiles();
            renderMatchesTab();
            renderMessagesTab();
        }
    });

    // 2. Real-time updates from other devices
    socket.on('db_broadcast', (data) => {
        const { key, value } = data;
        localStorage.setItem(key, value);
        console.log(`Received update for ${key}`);

        // Trigger our usual local storage handler manually (needed because same-window storage set doesn't fire event)
        window.dispatchEvent(new StorageEvent('storage', {
            key: key,
            newValue: value
        }));
    });
}

// Custom wrapper to replace localStorage.setItem
function syncDbSetItem(key, value) {
    // 1. Save to local browser memory
    localStorage.setItem(key, value);
    
    // 2. Broadcast to other devices
    if (socket) {
        socket.emit('db_update', { key, value });
    }
}

// Mock Data for "Browse" feed
const mockProfiles = [
    { id: 1, name: "Aisha", age: 24, gender: "female", bio: "Love traveling and coffee", location: "Mumbai", photo: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=800", interests: ["travel", "coffee"] },
    { id: 2, name: "Rahul", age: 26, gender: "male", bio: "Software engineer, weekend guitarist.", location: "Delhi", photo: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=800", interests: ["music", "tech"] },
    { id: 3, name: "Priya", age: 23, gender: "female", bio: "Dog mom, movie buff.", location: "Bangalore", photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=800", interests: ["movies", "dogs"] },
    { id: 4, name: "Karan", age: 28, gender: "male", bio: "Fitness enthusiast, foodie.", location: "Mumbai", photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=800", interests: ["sports", "food"] },
];

// === DOM Elements ===
// Views
const authView = document.getElementById('auth-view');
const forgotPasswordView = document.getElementById('forgot-password-view');
const resetPasswordView = document.getElementById('reset-password-view');
const profileCreationView = document.getElementById('profile-creation-view');
const dashboardView = document.getElementById('dashboard-view');
const reelsView = document.getElementById('reels-view');

// Forms & Inputs
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const forgotPasswordForm = document.getElementById('forgot-password-form');
const resetPasswordForm = document.getElementById('reset-password-form');
const profileForm = document.getElementById('profile-form');
const photoInput = document.getElementById('profile-photo');
const photoPreview = document.getElementById('photo-preview');
let uploadedPhotoData = null;

const videoInput = document.getElementById('profile-video');
const videoPreview = document.getElementById('video-preview');
let uploadedVideoData = null;

// Search & Filter
const searchInput = document.getElementById('search-profiles');

// Modals & Feedback
const toast = document.getElementById('toast');
const interactionModal = document.getElementById('interaction-modal');
const modalBody = document.getElementById('modal-body');
const closeModal = document.querySelector('.close-modal');

// === Helper / State Retrievers ===
function getBlockedUsers() {
    if (!currentUser) return [];
    const allBlocks = JSON.parse(localStorage.getItem(DB_BLOCKS_KEY) || '{}');
    return allBlocks[currentUser.email] || [];
}

function getLikes(profileId) {
    const allLikes = JSON.parse(localStorage.getItem(DB_LIKES_KEY) || '{}');
    return allLikes[profileId] || [];
}

function hasUserLiked(profileId) {
    if (!currentUser) return false;
    return getLikes(profileId).includes(currentUser.email);
}

// === Initialization ===
function init() {
    loadUserSession();
    setupEventListeners();
}

function loadUserSession() {
    const saved = localStorage.getItem(DB_CURRENT_USER_KEY);
    if (saved) {
        currentUser = JSON.parse(saved);
        applyTheme(currentUser.gender);
        showView(dashboardView);
        renderProfiles();
    } else {
        showView(authView);
    }
}

function setupCoreListeners() {

    // Initial render
    if (currentUser) {
        applyTheme(currentUser.gender);
        showView(dashboardView);
        updateNavProfile();
        renderProfiles();
    }

    // Sync across tabs
    window.addEventListener('storage', (e) => {
        if (!currentUser) return;
        if (e.key === DB_MATCHES_KEY || e.key === DB_COMMENTS_KEY || e.key === DB_USERS_KEY) {
            renderProfiles();
            renderMatchesTab();
            renderMessagesTab();
        }
        if (e.key === DB_CHATS_KEY) {
            renderMessagesTab(); // Update sidebar last messages

            // Check if we need to show a notification toast
            try {
                const newChats = JSON.parse(e.newValue || '{}');
                const oldChats = JSON.parse(e.oldValue || '{}');

                // Find which chat changed
                for (const chatId in newChats) {
                    const newLength = newChats[chatId].length;
                    const oldLength = oldChats[chatId] ? oldChats[chatId].length : 0;

                    if (newLength > oldLength) {
                        const latestMsg = newChats[chatId][newLength - 1];
                        // If I received this message
                        if (latestMsg.sender !== currentUser.email && chatId.includes(currentUser.email)) {
                            showToast(`New message received! Check your Messages tab.`);

                            // If this chat is currently open, instantly re-render it
                            const otherUserId = chatId.replace(currentUser.email, '').replace('_', '');
                            if (activeChatUserId === otherUserId) {
                                renderChatHistory();
                            }
                        }
                    }
                }
            } catch (err) {
                console.error("Error parsing chats sync", err);
            }
        }

        // --- Cross-tab Calling Handler ---
        if (e.key === DB_CALLS_KEY) {
            try {
                const calls = JSON.parse(e.newValue || '{}');
                // Check if anyone is calling ME
                const myIncomingCall = Object.values(calls).find(c => c.receiver === currentUser.email && c.status === 'calling');

                if (myIncomingCall) {
                    showIncomingCallModal(myIncomingCall.caller, myIncomingCall.type);
                } else {
                    // Check if an existing call I'm involved in just got updated
                    // Either I'm the caller, or I'm the receiver.
                    const myActiveCall = Object.values(calls).find(c => c.caller === currentUser.email || c.receiver === currentUser.email);
                    if (myActiveCall) {
                        if (myActiveCall.status === 'accepted') {
                            showActiveCallModal(myActiveCall.type, myActiveCall.caller === currentUser.email ? myActiveCall.receiver : myActiveCall.caller);
                        } else if (myActiveCall.status === 'declined' || myActiveCall.status === 'ended') {
                            hideCallModals();
                            if (myActiveCall.status === 'declined' && myActiveCall.caller === currentUser.email) {
                                showToast("Call was declined.");
                            } else if (myActiveCall.status === 'ended') {
                                showToast("Call ended.");
                            }

                            // Cleanup state if I'm the caller and it's over
                            if (myActiveCall.caller === currentUser.email) {
                                const latestCalls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
                                delete latestCalls[currentUser.email];
                                syncDbSetItem(DB_CALLS_KEY, JSON.stringify(latestCalls));
                            }
                        }
                    } else {
                        hideCallModals();
                    }
                }
            } catch (err) {
                console.error("Error parsing calls sync", err);
            }
        }
    });

    // Fallback for file:// protocol where 'storage' events don't fire across tabs
    if (window.location.protocol === 'file:') {
        let lastKnownCalls = localStorage.getItem(DB_CALLS_KEY);
        let lastKnownChats = localStorage.getItem(DB_CHATS_KEY);

        setInterval(() => {
            if (!currentUser) return;

            const currentCalls = localStorage.getItem(DB_CALLS_KEY);
            if (currentCalls !== lastKnownCalls) {
                // Manually trigger the storage handler logic for calls
                window.dispatchEvent(new StorageEvent('storage', {
                    key: DB_CALLS_KEY,
                    oldValue: lastKnownCalls,
                    newValue: currentCalls
                }));
                lastKnownCalls = currentCalls;
            }

            const currentChats = localStorage.getItem(DB_CHATS_KEY);
            if (currentChats !== lastKnownChats) {
                window.dispatchEvent(new StorageEvent('storage', {
                    key: DB_CHATS_KEY,
                    oldValue: lastKnownChats,
                    newValue: currentChats
                }));
                lastKnownChats = currentChats;
            }
        }, 1000);
    }

}

function switchTab(tabName) {
    // Update active button state
    document.querySelectorAll('.nav-links .nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.bottom-nav .nav-btn').forEach(b => b.classList.remove('active'));
    
    const activeTopBtn = document.querySelector(`.nav-links .nav-btn[data-tab="${tabName}"]`);
    if (activeTopBtn) activeTopBtn.classList.add('active');
    
    const activeBottomBtn = document.querySelector(`.bottom-nav .nav-btn[data-tab="${tabName}"]`);
    if (activeBottomBtn) activeBottomBtn.classList.add('active');

    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));

    // Show requested tab content
    const targetContent = document.getElementById(`${tabName}-container`);
    if (targetContent) targetContent.classList.remove('hidden');

    // Trigger specific renders if needed
    if (tabName === 'browse') {
        renderProfiles();
    } else if (tabName === 'clips') {
        renderClipsTab();
    } else if (tabName === 'matches') {
        renderMatchesTab();
    } else if (tabName === 'messages') {
        renderMessagesTab();
        // Reset message view state anytime we click the tab
        if (!activeChatUserId) {
            document.querySelector('.chat-sidebar').style.display = 'flex';
            if (window.innerWidth <= 768) {
                document.getElementById('chat-main-view').style.display = 'none';
            }
        }
    }
}

function renderMatchesTab() {
    const list = document.getElementById('matches-list');
    if (!list) return;
    list.innerHTML = '';

    const allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
    const myMatches = allMatches[currentUser.email] || {};

    // Find who we are mutually matched with
    const matchedEmails = Object.keys(myMatches).filter(email => myMatches[email] === 'matched');

    if (matchedEmails.length === 0) {
        list.innerHTML = `<p style="color:var(--text-muted);">No matches yet. Keep browsing!</p>`;
        return;
    }

    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
    const combinedProfiles = [...mockProfiles, ...registeredProfiles];
    const blockedList = getBlockedUsers();

    matchedEmails.forEach(email => {
        if (blockedList.includes(email)) return;

        const p = combinedProfiles.find(profile => profile.id === email || profile.name === email);
        if (!p) return;

        const card = document.createElement('div');
        card.className = 'profile-card';
        card.innerHTML = `
            <div class="profile-image-container">
                <img src="${p.photo || 'https://via.placeholder.com/500x500.png?text=Avatar'}" alt="${p.name}" class="profile-img">
            </div>
            <div class="profile-info">
                <h3>${p.name}, ${p.age}</h3>
                <p style="margin-bottom: 5px; font-size: 0.9rem; color: var(--text-muted);"><i class="fa-solid fa-location-dot"></i> ${p.location || 'Unknown'}</p>
                <div class="profile-actions" style="margin-top: 15px;">
                    <button class="action-btn glass-panel" onclick="openChatWith('${p.id}')" style="width: 100%; border-radius: 15px;">
                        <i class="fa-solid fa-message"></i> Message
                    </button>
                </div>
            </div>
        `;
        list.appendChild(card);
    });
}

function renderMessagesTab() {
    const chatList = document.getElementById('chat-list');
    if (!chatList) return;

    const allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
    const myMatches = allMatches[currentUser.email] || {};
    const matchedEmails = Object.keys(myMatches).filter(email => myMatches[email] === 'matched');

    chatList.innerHTML = '';

    if (matchedEmails.length === 0) {
        chatList.innerHTML = `<div style="padding: 15px; color: var(--text-muted); text-align: center;">No conversations yet.</div>`;
        return;
    }

    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
    const combinedProfiles = [...mockProfiles, ...registeredProfiles];
    const blockedList = getBlockedUsers();

    matchedEmails.forEach(email => {
        if (blockedList.includes(email)) return;

        const p = combinedProfiles.find(profile => profile.id === email || profile.name === email);
        if (!p) return;

        // Get last message info
        const chatId = [currentUser.email, p.id].sort().join('_');
        const allChats = JSON.parse(localStorage.getItem(DB_CHATS_KEY) || '{}');
        const chatHistory = allChats[chatId] || [];
        const lastMsg = chatHistory.length > 0 ? chatHistory[chatHistory.length - 1].text : 'Start a conversation';

        const item = document.createElement('div');
        item.className = 'contact-item';
        item.dataset.chatId = p.id;
        item.onclick = () => openChatWith(p.id);
        item.innerHTML = `
            <img src="${p.photo || 'https://via.placeholder.com/500x500.png?text=Avatar'}" class="contact-img">
            <div class="contact-info">
                <h4>${p.name}</h4>
                <p>${lastMsg}</p>
            </div>
        `;
        chatList.appendChild(item);
    });
}

let activeChatUserId = null;

window.openChatWith = function (targetId) {
    if (!currentUser) return;

    switchTab('messages');
    activeChatUserId = targetId;

    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
    const combinedProfiles = [...mockProfiles, ...registeredProfiles];
    const p = combinedProfiles.find(profile => profile.id === targetId || profile.name === targetId);

    if (!p) return;

    // Update Sidebar Active State
    document.querySelectorAll('.contact-item').forEach(el => el.classList.remove('active'));
    const activeItem = document.querySelector(`.contact-item[data-chat-id="${targetId}"]`);
    if (activeItem) activeItem.classList.add('active');

    // Update Main Chat Header
    document.getElementById('chat-header').classList.remove('hidden');
    document.getElementById('active-chat-img').src = p.photo || 'https://via.placeholder.com/500x500.png?text=Avatar';
    document.getElementById('active-chat-name').textContent = p.name;
    document.getElementById('chat-input-area').classList.remove('hidden');
    document.getElementById('chat-back-btn').classList.remove('hidden');

    // Ensure main view is visible when opening chat
    document.getElementById('chat-main-view').style.display = 'flex';

    // On mobile screens, hide sidebar
    if (window.innerWidth <= 768) {
        document.querySelector('.chat-sidebar').style.display = 'none';
    }

    renderChatHistory();
}

window.closeChat = function () {
    activeChatUserId = null;

    // Always show sidebar and hide chat view when coming back
    document.querySelector('.chat-sidebar').style.display = 'flex';
    document.getElementById('chat-main-view').style.display = 'none';

    // Hide chat header and input
    document.getElementById('chat-header').classList.add('hidden');
    document.getElementById('chat-input-area').classList.add('hidden');

    // Reset messages container to placeholder
    const msgContainer = document.getElementById('chat-messages');
    msgContainer.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding-top: 50px;">Select a conversation to start messaging</div>`;

    // De-select active states
    document.querySelectorAll('.contact-item').forEach(el => el.classList.remove('active'));
}

function renderChatHistory() {
    if (!activeChatUserId) return;
    const msgContainer = document.getElementById('chat-messages');
    msgContainer.innerHTML = '';

    const chatId = [currentUser.email, activeChatUserId].sort().join('_');
    const allChats = JSON.parse(localStorage.getItem(DB_CHATS_KEY) || '{}');
    const chatHistory = allChats[chatId] || [];

    if (chatHistory.length === 0) {
        msgContainer.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding-top: 50px;">Say Hi! 👋</div>`;
        return;
    }

    let hasUnread = false;
    chatHistory.forEach(msg => {
        const bubble = document.createElement('div');
        const isSentByMe = msg.sender === currentUser.email;
        bubble.className = `chat-message ${isSentByMe ? 'sent' : 'received'}`;
        
        if (msg.type === 'image') {
            bubble.innerHTML = `<img src="${msg.content}" class="chat-media">`;
        } else if (msg.type === 'video') {
            bubble.innerHTML = `<video src="${msg.content}" controls class="chat-media"></video>`;
        } else if (msg.type === 'location') {
            bubble.innerHTML = `
                <div style="font-size: 0.9rem; margin-bottom: 5px;"><i class="fa-solid fa-location-dot"></i> Shared Location</div>
                <a href="${msg.content}" target="_blank" class="chat-location-link">Open in Maps</a>
            `;
        } else if (msg.type === 'audio') {
            bubble.innerHTML = `
                <audio src="${msg.content}" controls style="width: 200px; height: 40px; border-radius: 20px; outline: none;"></audio>
            `;
        } else {
            // Default text
            bubble.textContent = msg.content || msg.text;
        }
        
        msgContainer.appendChild(bubble);

        // Mark received unread messages as read
        if (!isSentByMe && !msg.isRead) {
            msg.isRead = true;
            hasUnread = true;
        }
    });

    if (hasUnread) {
        syncDbSetItem(DB_CHATS_KEY, JSON.stringify(allChats));
    }

    // Scroll to bottom
    msgContainer.scrollTop = msgContainer.scrollHeight;
}

// Send Message Handler
document.addEventListener('DOMContentLoaded', () => {
    // Wait for DOM dynamically since input is generated
    const chatInput = document.getElementById('chat-message-input');
    const sendBtn = document.getElementById('chat-send-btn');

    if (chatInput && sendBtn) {
        sendBtn.addEventListener('click', sendChatMessage);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendChatMessage();
        });
    }
});

function sendChatMessage() {
    if (!activeChatUserId || !currentUser) return;

    const input = document.getElementById('chat-message-input');
    const text = input.value.trim();
    if (!text) return;
    
    appendMessageToStorage({ type: 'text', content: text });
    input.value = '';
}

function appendMessageToStorage(messageData) {
    const chatId = [currentUser.email, activeChatUserId].sort().join('_');
    const allChats = JSON.parse(localStorage.getItem(DB_CHATS_KEY) || '{}');
    if (!allChats[chatId]) allChats[chatId] = [];

    allChats[chatId].push({
        sender: currentUser.email,
        type: messageData.type,
        content: messageData.content,
        timestamp: new Date().toISOString(),
        isRead: false
    });

    syncDbSetItem(DB_CHATS_KEY, JSON.stringify(allChats));

    renderChatHistory();
    // Re-render sidebar to show last message
    renderMessagesTab();

    // Reselect active item
    const activeItem = document.querySelector(`.contact-item[data-chat-id="${activeChatUserId}"]`);
    if (activeItem) activeItem.classList.add('active');
}

window.handleChatMediaUpload = function(event, type) {
    if (!activeChatUserId || !currentUser) return;
    
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function (e) {
            try {
                appendMessageToStorage({ type: type, content: e.target.result });
            } catch(err) {
                 if (err.name === 'QuotaExceededError' || err.code === 22) {
                    showToast("File too large to send! Try a smaller file.");
                }
            }
        };
        reader.readAsDataURL(file);
    }
    // Reset input
    event.target.value = '';
}

window.sendChatLocation = function() {
    if (!activeChatUserId || !currentUser) return;
    
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            const mapLink = `https://www.google.com/maps?q=${lat},${lng}`;
            appendMessageToStorage({ type: 'location', content: mapLink });
        }, (error) => {
            showToast("Failed to get location.");
        });
    } else {
        showToast("Geolocation is not supported by this browser.");
    }
}

// === Voice Notes Logic ===
let mediaRecorder;
let audioChunks = [];
let isRecording = false;

window.startVoiceRecording = async function() {
    if (!activeChatUserId || !currentUser) return;
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        
        mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) audioChunks.push(e.data);
        };
        
        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' }); // webm/mp4 common for web audio
            const reader = new FileReader();
            reader.readAsDataURL(audioBlob);
            reader.onloadend = () => {
                const base64Audio = reader.result;
                appendMessageToStorage({ type: 'audio', content: base64Audio });
            };
            
            // Stop tracks to release mic
            stream.getTracks().forEach(track => track.stop());
        };
        
        mediaRecorder.start();
        isRecording = true;
        
        // Visual indicator
        const recordBtn = document.getElementById('chat-record-audio-btn');
        if (recordBtn) recordBtn.style.color = '#e74c3c'; // red dot effect
        
    } catch (err) {
        console.error("Error accessing microphone", err);
        showToast("Microphone access denied or unavailable.");
    }
}

window.stopVoiceRecording = function() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        isRecording = false;
        
        const recordBtn = document.getElementById('chat-record-audio-btn');
        if (recordBtn) recordBtn.style.color = ''; // reset color
    }
}
// === View Management ===
function showView(viewElement) {
    const views = [authView, forgotPasswordView, resetPasswordView, profileCreationView, dashboardView, reelsView];
    views.forEach(v => {
        if (v) v.classList.add('hidden');
        if (v) v.classList.remove('active');
    });
    viewElement.classList.remove('hidden');

    // Add active class after a tiny delay for CSS transition
    setTimeout(() => {
        viewElement.classList.add('active');
    }, 50);
}
// === Theming ===
function applyTheme(gender) {
    if (gender === 'female') {
        document.documentElement.setAttribute('data-theme', 'female');
    } else if (gender === 'male') {
        document.documentElement.setAttribute('data-theme', 'male');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
}

// === Toast Notifications ===
function showToast(message) {
    toast.textContent = message;
    toast.classList.remove('hidden');
    setTimeout(() => {
        interactionModal.classList.add('hidden'); // Changed closeModal() to interactionModal.classList.add('hidden')
        toast.classList.add('hidden'); // Added to hide toast itself
    }, 2000);
}

// === Reels Logic ===
window.openReels = function (profileId) {
    // profileId comes as a string from the HTML onclick, parse it or find by loose equality
    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
    const combinedProfiles = [...mockProfiles, ...registeredProfiles];

    const profile = combinedProfiles.find(p => p.id == profileId || p.id === profileId);
    if (!profile) return;

    const container = document.getElementById('reels-container');
    container.innerHTML = ''; // Clear old

    if (profile.video) {
        const item = document.createElement('div');
        item.className = 'reel-item';
        item.innerHTML = `
            <video src="${profile.video}" controls autoplay loop style="width:100%; height:100%; object-fit:cover;"></video>
            <div class="reel-info">
                <h3>${profile.name}'s Video</h3>
                <p>${profile.bio || ''}</p>
            </div>
        `;
        container.appendChild(item);
    } else {
        // Create 3 mock videos explicitly for them
        const mockVideos = [
            `https://images.unsplash.com/photo-1542204165-65bf26472b9b?auto=format&fit=crop&q=80&w=1080`,
            `https://images.unsplash.com/photo-1543884846-aa97a44fceb1?auto=format&fit=crop&q=80&w=1080`,
            `https://images.unsplash.com/photo-1521252659862-eec69941b071?auto=format&fit=crop&q=80&w=1080`
        ];

        mockVideos.forEach((src, index) => {
            const item = document.createElement('div');
            item.className = 'reel-item';

            // We use images styled like videos since actual video hotlinking isn't always reliable
            item.innerHTML = `
                <img src="${src}" alt="Reel ${index + 1}">
                <div class="reel-info">
                    <h3>${profile.name}'s Vibe #${index + 1}</h3>
                    <p>${profile.bio} - Just chilling!</p>
                </div>
            `;
            container.appendChild(item);
        });
    }

    showView(reelsView);
}

window.closeReels = function () {
    showView(dashboardView);
}

// === Auth Logic ===
function handleSignup(e) {
    e.preventDefault();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;

    // Auth Fix: more robust check
    let users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    if (users[email]) {
        showToast("Email already exists. Please login.");
        return;
    }

    users[email] = { password, email };
    syncDbSetItem(DB_USERS_KEY, JSON.stringify(users));

    // Store initial minimal data for the session
    currentUser = users[email];
    localStorage.setItem(DB_CURRENT_USER_KEY, JSON.stringify(currentUser));

    showToast("Signup successful. Please create profile.");
    showView(profileCreationView);
}

function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    let users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');

    // Auth Fix: strict check on existence and password match
    if (!users[email]) {
        showToast("Account not found. Please sign up.");
        return;
    }

    if (users[email].password !== password) {
        showToast("Invalid password.");
        return;
    }

    currentUser = users[email];
    localStorage.setItem(DB_CURRENT_USER_KEY, JSON.stringify(currentUser));

    if (!currentUser.name) {
        showView(profileCreationView);
    } else {
        applyTheme(currentUser.gender);
        showView(dashboardView);
        switchTab('browse');
        renderProfiles();

        // Check for incoming match requests
        let allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
        let pendingCount = 0;

        // Iterate over all matches to see who requested currentUser
        for (const [senderEmail, targets] of Object.entries(allMatches)) {
            if (targets[currentUser.email] === 'requested') {
                pendingCount++;
            }
        }

        if (pendingCount > 0) {
            showToast(`You have ${pendingCount} new match request(s)!`);
        } else {
            showToast("Welcome back!");
        }

        updateNavProfile();
        checkOfflineMessages();
    }
}

function checkOfflineMessages() {
    if (!currentUser) return;
    const allChats = JSON.parse(localStorage.getItem(DB_CHATS_KEY) || '{}');
    let unreadCount = 0;

    for (const chatId in allChats) {
        if (chatId.includes(currentUser.email)) {
            const history = allChats[chatId];
            history.forEach(msg => {
                if (msg.sender !== currentUser.email && !msg.isRead) {
                    unreadCount++;
                }
            });
        }
    }

    if (unreadCount > 0) {
        setTimeout(() => {
            showToast(`You have ${unreadCount} new message${unreadCount > 1 ? 's' : ''}!`);
        }, 1000);
    }
}

// User Info Utility
function updateNavProfile() {
    const navUserInfo = document.getElementById('nav-user-info');
    const navUserImg = document.getElementById('nav-user-img');
    const navUserName = document.getElementById('nav-user-name');

    if (currentUser && currentUser.name) {
        navUserImg.src = currentUser.photo || 'https://via.placeholder.com/150';
        navUserName.textContent = currentUser.name;
        navUserInfo.classList.remove('hidden');
    } else {
        navUserInfo.classList.add('hidden');
    }
}

// === Profile Dropdown Actions ===
window.toggleProfileDropdown = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('profile-dropdown-menu');
    menu.classList.toggle('hidden');
}

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
    const menu = document.getElementById('profile-dropdown-menu');
    const container = document.querySelector('.profile-dropdown-container');
    if (menu && container && !menu.classList.contains('hidden') && !container.contains(e.target)) {
        menu.classList.add('hidden');
    }
});

window.handleRenameProfile = function () {
    toggleProfileDropdown(); // close menu
    const newName = prompt("Enter your new profile name:", currentUser.name);

    if (newName && newName.trim() !== "" && newName !== currentUser.name) {
        const users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');

        // Update user record
        currentUser.name = newName.trim();
        users[currentUser.email] = currentUser;

        // Save back to local storage
        syncDbSetItem(DB_USERS_KEY, JSON.stringify(users));
        localStorage.setItem(DB_CURRENT_USER_KEY, JSON.stringify(currentUser));

        // Update UI locally
        updateNavProfile();
        renderProfiles();

        showToast("Profile renamed successfully!");
    }
}

window.handleDeactivateAccount = function () {
    toggleProfileDropdown(); // close menu
    const confirmed = confirm("Are you SURE you want to deactivate your account? This action cannot be undone and you will lose all matches and messages.");

    if (confirmed) {
        const users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
        const email = currentUser.email;

        // 1. Remove from Users DB
        delete users[email];
        syncDbSetItem(DB_USERS_KEY, JSON.stringify(users));

        // 2. Remove Match references
        let allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
        delete allMatches[email]; // delete their outgoing requests/matches
        for (const [otherUser, relations] of Object.entries(allMatches)) {
            if (relations[email]) {
                delete relations[email]; // delete incoming references
            }
        }
        syncDbSetItem(DB_MATCHES_KEY, JSON.stringify(allMatches));

        // 3. Log out and clear current user
        currentUser = null;
        localStorage.removeItem(DB_CURRENT_USER_KEY);

        showToast("Your account has been deactivated.");

        // Redirect to Login view
        showLogin();
    }
}

// === Forgot Password Logic ===
let resettingEmail = null;

window.showForgotPassword = function (e) {
    if (e) e.preventDefault();
    showView(forgotPasswordView);
}

window.showLogin = function (e) {
    if (e) e.preventDefault();
    showView(authView);
    signupForm.classList.add('hidden');
    loginForm.classList.remove('hidden');
}

function handleForgotPasswordVerify(e) {
    e.preventDefault();
    const email = document.getElementById('forgot-email').value.trim();
    let users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');

    if (!users[email]) {
        showToast("Email not found in our system.");
        return;
    }

    resettingEmail = email;
    showView(resetPasswordView);
}

function handlePasswordUpdate(e) {
    e.preventDefault();
    const newPassword = document.getElementById('reset-password').value;

    if (!resettingEmail) {
        showToast("Session expired. Please start again.");
        showLogin();
        return;
    }

    let users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    if (users[resettingEmail]) {
        users[resettingEmail].password = newPassword;
        syncDbSetItem(DB_USERS_KEY, JSON.stringify(users));
        showToast("Password updated successfully!");

        // Reset state & go logic
        resettingEmail = null;
        document.getElementById('reset-password-form').reset();
        document.getElementById('forgot-password-form').reset();
        showLogin();
    } else {
        showToast("Error updating password.");
    }
}

function handleLogout() {
    currentUser = null;
    localStorage.removeItem(DB_CURRENT_USER_KEY);
    isProfileOrderInitialized = false; // reset feed randomization
    applyTheme('neutral');
    showView(authView);
    showToast("Logged out successfully.");
}

// === Photo & Video Upload Logic ===
photoInput.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function (event) {
            uploadedPhotoData = event.target.result;
            photoPreview.src = uploadedPhotoData;
            photoPreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }
});

if (videoInput) {
    videoInput.addEventListener('change', function (e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function (event) {
                uploadedVideoData = event.target.result;
                videoPreview.src = uploadedVideoData;
                videoPreview.style.display = 'block';
            };
            reader.readAsDataURL(file);
        }
    });
}

// === Profile Logic ===
function handleProfileSave(e) {
    e.preventDefault();
    const name = document.getElementById('profile-name').value;
    const age = document.getElementById('profile-age').value;
    const gender = document.getElementById('profile-gender').value;
    const location = document.getElementById('profile-location').value;
    const bio = document.getElementById('profile-bio').value;

    let photo = uploadedPhotoData || "https://via.placeholder.com/500x500.png?text=Avatar";
    let video = uploadedVideoData || null;

    currentUser = { ...currentUser, name, age, gender, location, bio, photo, video };

    // Save to DB
    let users = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    try {
        users[currentUser.email] = currentUser;
        syncDbSetItem(DB_USERS_KEY, JSON.stringify(users));
        localStorage.setItem(DB_CURRENT_USER_KEY, JSON.stringify(currentUser));
    } catch (err) {
        if (err.name === 'QuotaExceededError' || err.code === 22) {
            showToast("Video file too large to save! Try a smaller video (under ~3MB).");
            return;
        }
        console.error(err);
    }

    applyTheme(gender);
    showView(dashboardView);
    switchTab('browse');
    updateNavProfile();
    renderProfiles();
    showToast("Profile saved successfully!");
}

// === Dashboard Logic ===
// === Core Rendering ===
let isProfileOrderInitialized = false;
let sessionProfileOrder = [];

function renderProfiles() {
    const grid = document.getElementById('profiles-grid');
    grid.innerHTML = '';

    const searchTerm = document.getElementById('search-profiles').value.toLowerCase();

    // Check match states for buttons
    const allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
    const myMatches = allMatches[currentUser.email] || {};

    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers)
        .filter(u => u.name && u.email !== currentUser.email)
        .map(u => ({ id: u.email, ...u }));

    let combinedProfiles = [...mockProfiles, ...registeredProfiles];
    
    // Randomize profiles per session
    if (!isProfileOrderInitialized) {
        combinedProfiles.sort(() => 0.5 - Math.random());
        sessionProfileOrder = combinedProfiles.map(p => p.id);
        isProfileOrderInitialized = true;
    } else {
        combinedProfiles.sort((a, b) => {
            let indexA = sessionProfileOrder.indexOf(a.id);
            let indexB = sessionProfileOrder.indexOf(b.id);
            if(indexA === -1) indexA = 9999;
            if(indexB === -1) indexB = 9999;
            return indexA - indexB;
        });
    }

    const blockedList = getBlockedUsers();

    combinedProfiles.forEach(p => {
        // Exclude same gender matches
        if (p.gender === currentUser.gender) return;
        // Search filter
        if (searchTerm && !p.name.toLowerCase().includes(searchTerm)) return;
        // Block filter
        if (blockedList.includes(String(p.id))) return;

        const card = document.createElement('div');
        card.className = 'profile-card';

        // Check Match Status
        // 1. Did I request them?
        const outState = myMatches[p.id] || 'none'; // 'none', 'requested', 'matched'

        // 2. Did they request me?
        const theirMatches = allMatches[p.id] || {};
        const inState = theirMatches[currentUser.email] || 'none';

        // Evaluate effective state
        let effectiveState = 'none';

        if (outState === 'matched' || inState === 'matched') {
            effectiveState = 'matched';
        } else if (inState === 'requested') {
            // They requested me! I can accept.
            effectiveState = 'received_request';
        } else if (outState === 'requested') {
            // I requested them. Waiting.
            effectiveState = 'sent_request';
        }

        let buttonsHTML = '';
        if (effectiveState === 'none') {
            buttonsHTML = `<button class="action-btn match-btn glass-panel" onclick="handleMatchAction('${p.id}', 'request')" style="flex: 1; padding: 12px; font-weight: bold;">
                            <i class="fa-solid fa-heart"></i> Match
                           </button>`;
        } else if (effectiveState === 'sent_request') {
            buttonsHTML = `<button class="action-btn match-btn glass-panel" style="background: rgba(46, 204, 113, 0.4); cursor: not-allowed; flex: 1; padding: 12px; font-weight: bold;" disabled>
                            <i class="fa-solid fa-clock"></i> Request Sent...
                           </button>`;
        } else if (effectiveState === 'received_request') {
            buttonsHTML = `
                <div style="display: flex; gap: 5px; width: 100%;">
                    <button class="action-btn match-btn glass-panel" style="background: var(--accent-color); flex: 1; padding: 12px; font-weight: bold;" onclick="handleMatchAction('${p.id}', 'accept')">
                        <i class="fa-solid fa-check"></i> Accept Match!
                    </button>
                    <button class="action-btn match-btn glass-panel" style="background: #e74c3c; flex: 1; border-color: #e74c3c; color: white; padding: 12px; font-weight: bold;" onclick="handleMatchAction('${p.id}', 'reject')">
                        <i class="fa-solid fa-xmark"></i> Reject
                    </button>
                </div>
            `;
        } else if (effectiveState === 'matched') {
            buttonsHTML = `
                <div style="width: 100%; display: flex; flex-direction: column; gap: 10px;">
                    <div class="matched-indicator"><i class="fa-solid fa-check-double"></i> Matched!</div>
                    <div style="display: flex; gap: 10px; width: 100%;">
                        <button class="action-btn glass-panel" onclick="startCall('video', '${p.name}')" style="flex: 1;"><i class="fa-solid fa-video"></i> Video Call</button>
                        <button class="action-btn glass-panel" onclick="startCall('audio', '${p.name}')" style="flex: 1;"><i class="fa-solid fa-phone"></i> Audio Call</button>
                    </div>
                </div>
            `;
        }

        // --- NEW COMMENTS HTML GENERATION ---
        // Grab comments for this profile
        const allComments = JSON.parse(localStorage.getItem(DB_COMMENTS_KEY) || '{}');
        const profileComments = allComments[p.id] || [];

        // Generate existing comments
        let commentsListHTML = profileComments.map(c => `
            <div class="comment-item">
                <strong>${c.author}</strong>: ${c.text}
            </div>
        `).join('');

        // Provide an input for new comments
        const commentSectionHTML = `
            <div class="comments-section" id="comments-${p.id}" style="display: none;">
                <div class="comments-list" id="comments-list-${p.id}">
                    ${commentsListHTML}
                </div>
                <div class="comment-input-area">
                    <input type="text" id="comment-input-${p.id}" placeholder="Type a message...">
                    <button onclick="postComment('${p.id}')"><i class="fa-solid fa-paper-plane"></i></button>
                </div>
            </div>
        `;

        card.innerHTML = `
            <div class="profile-image-container" ondblclick="openReels('${p.id}')" style="cursor: pointer; z-index: 10;" title="Double click for Video">
                <img src="${p.photo}" alt="${p.name}" class="profile-img">
                <div style="position: absolute; bottom: 8px; right: 8px; font-size: 0.7rem; background: rgba(0,0,0,0.6); color: white; padding: 2px 6px; border-radius: 4px; pointer-events: none;"><i class="fa-solid fa-video"></i> Dbl Click</div>
            </div>
            <div class="profile-info">
                <h3><span ondblclick="openReels('${p.id}')" style="cursor: pointer; text-decoration: underline;" title="Double click for Video">${p.name}</span>, ${p.age}</h3>
                <p style="margin-bottom: 5px; font-size: 0.9rem; color: var(--text-muted);"><i class="fa-solid fa-location-dot"></i> ${p.location || 'Unknown'}</p>
                <p>${p.bio}</p>
                <div class="profile-actions" style="display: flex; flex-direction: column; gap: 15px;">
                    <!-- Top row: Like, Comment, Block (Icons only, except like count badge) -->
                    <div style="display: flex; justify-content: center; gap: 20px;">
                        <button class="action-btn glass-panel ${hasUserLiked(p.id) ? 'active' : ''}" onclick="handleLike('${p.id}')" style="padding: 10px 15px; border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center;" title="Like">
                            <i class="fa-solid fa-thumbs-up"></i> <span class="badge" style="position: absolute; top: 0; right: 0; transform: translate(50%, -50%);">${getLikes(p.id).length > 0 ? getLikes(p.id).length : ''}</span>
                        </button>
                        ${effectiveState === 'matched'
                ? `<button class="action-btn glass-panel" onclick="openChatWith('${p.id}')" style="padding: 10px 15px; border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center; color: var(--primary-color);" title="Messages"><i class="fa-solid fa-message"></i></button>`
                : `<button class="action-btn glass-panel" onclick="toggleCommentSection('${p.id}')" style="padding: 10px 15px; border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center; color: var(--primary-color);" title="Comment"><i class="fa-solid fa-comment"></i></button>`
            }
                        <button class="action-btn glass-panel block-btn" onclick="handleBlock('${p.id}', '${p.name}')" style="padding: 10px 15px; border-radius: 50%; width: 50px; height: 50px; display: flex; align-items: center; justify-content: center; color: #e74c3c;" title="Block">
                            <i class="fa-solid fa-ban"></i>
                        </button>
                    </div>
                    
                    <!-- Bottom row: Match action (Word + Icon) -->
                    <div style="display: flex; width: 100%;">
                        ${buttonsHTML}
                    </div>
                </div>
                ${commentSectionHTML}
            </div>
        `;
        grid.appendChild(card);
    });
}

function renderClipsTab() {
    const feed = document.getElementById('clips-feed');
    if (!feed) return;
    feed.innerHTML = '';
    
    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
    const combinedProfiles = [...mockProfiles, ...registeredProfiles];
    
    let clips = [];
    
    // Add real mock clips for visual appeal
    const mockClipsUrls = [
        `https://images.unsplash.com/photo-1542204165-65bf26472b9b?auto=format&fit=crop&q=80&w=1080`,
        `https://images.unsplash.com/photo-1543884846-aa97a44fceb1?auto=format&fit=crop&q=80&w=1080`,
        `https://images.unsplash.com/photo-1521252659862-eec69941b071?auto=format&fit=crop&q=80&w=1080`,
        `https://images.unsplash.com/photo-1502899576159-f224dc2349fa?auto=format&fit=crop&q=80&w=1080`,
        `https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=1080`
    ];
    
    combinedProfiles.forEach((p, idx) => {
        if(p.video) {
            clips.push({ type: 'video', src: p.video, profile: p });
        } else {
            // Give them a random clip URL based on their index
            clips.push({ type: 'image', src: mockClipsUrls[idx % mockClipsUrls.length], profile: p });
        }
    });
    
    // Every time the user clicks on 'Clips', we randomize the scrolling feed!
    clips.sort(() => 0.5 - Math.random());
    
    clips.forEach(clip => {
        const item = document.createElement('div');
        item.className = 'reel-item';
        
        const p = clip.profile;
        
        // Evaluate Match State for this clip
        const allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
        const myMatches = allMatches[currentUser.email] || {};
        const theirMatches = allMatches[p.id] || {};
        const outState = myMatches[p.id] || 'none';
        const inState = theirMatches[currentUser.email] || 'none';
        
        let effectiveState = 'none';
        if (outState === 'matched' || inState === 'matched') {
            effectiveState = 'matched';
        } else if (inState === 'requested') {
            effectiveState = 'received_request';
        } else if (outState === 'requested') {
            effectiveState = 'sent_request';
        }
        
        // Build Match Button purely as an icon
        let matchIconHtml = '';
        if (effectiveState === 'none') {
            matchIconHtml = `<button class="clip-action-btn glass-panel" onclick="handleMatchAction('${p.id}', 'request')" title="Match"><i class="fa-solid fa-heart"></i></button>`;
        } else if (effectiveState === 'sent_request') {
            matchIconHtml = `<button class="clip-action-btn glass-panel" style="color: #2ecc71;" disabled title="Request Sent"><i class="fa-solid fa-clock"></i></button>`;
        } else if (effectiveState === 'received_request') {
            matchIconHtml = `<button class="clip-action-btn glass-panel" style="color: var(--accent-color);" onclick="handleMatchAction('${p.id}', 'accept')" title="Accept Match"><i class="fa-solid fa-check"></i></button>`;
        } else if (effectiveState === 'matched') {
            matchIconHtml = `<button class="clip-action-btn glass-panel" style="color: #e74c3c;" onclick="openChatWith('${p.id}')" title="Message"><i class="fa-solid fa-message"></i></button>`;
        }
        
        // Build Comment Section HTML for Clips
        const allComments = JSON.parse(localStorage.getItem(DB_COMMENTS_KEY) || '{}');
        const profileComments = allComments[p.id] || [];
        
        let commentsListHTML = profileComments.map((c, index) => `
            <div class="comment-item clip-comment" id="clip-comment-${p.id}-${index}" ondblclick="deleteClipComment('${p.id}', ${index})">
                <strong>${c.author}</strong>: ${c.text}
            </div>
        `).join('');
        
        const clipCommentsSectionHTML = `
            <div class="clip-comments-container hidden glass-panel" id="clip-comments-${p.id}">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.2); padding-bottom: 5px;">
                    <h4 style="margin: 0;">Comments</h4>
                    <button onclick="toggleClipComments('${p.id}')" style="background: none; border: none; color: white; cursor: pointer;"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <div class="clip-comments-list" id="clip-comments-list-${p.id}">
                    ${commentsListHTML || '<p style="font-size:0.85rem; color:rgba(255,255,255,0.7); text-align:center;">No comments yet. Double tap to delete yours!</p>'}
                </div>
                <div class="comment-input-area" style="margin-top: 10px;">
                    <input type="text" id="clip-comment-input-${p.id}" placeholder="Type a message..." style="color: black; background: white;">
                    <button onclick="postClipComment('${p.id}')"><i class="fa-solid fa-paper-plane"></i></button>
                </div>
            </div>
        `;
        
        const actionsSidebar = `
            <div class="clip-actions-sidebar">
                ${matchIconHtml}
                <button class="clip-action-btn glass-panel" onclick="toggleClipComments('${p.id}')" title="Comments">
                    <i class="fa-solid fa-comment"></i>
                    <span style="font-size: 0.7rem; display: block; margin-top: 2px;">${profileComments.length}</span>
                </button>
            </div>
        `;

        const mediaHtml = clip.type === 'video' 
            ? `<video src="${clip.src}" controls autoplay loop muted style="width:100%; height:100%; object-fit:cover;"></video>`
            : `<img src="${clip.src}" alt="${clip.profile.name}">`;

        item.innerHTML = `
            ${mediaHtml}
            <div class="reel-info">
                <img src="${clip.profile.photo}" style="width: 40px; height: 40px; border-radius: 50%; border: 2px solid white; margin-bottom: 5px;">
                <h3>${clip.profile.name}</h3>
                <p>${clip.profile.bio || 'Living my best life ✨'}</p>
            </div>
            ${actionsSidebar}
            ${clipCommentsSectionHTML}
        `;
        
        feed.appendChild(item);
    });
}

// --- Clip specific comment handlers ---
window.toggleClipComments = function (profileId) {
    const el = document.getElementById(`clip-comments-${profileId}`);
    if (el) {
        el.classList.toggle('hidden');
    }
}

window.postClipComment = function (profileId) {
    const input = document.getElementById(`clip-comment-input-${profileId}`);
    const text = input.value.trim();
    if (!text) return;

    let allComments = JSON.parse(localStorage.getItem(DB_COMMENTS_KEY) || '{}');
    if (!allComments[profileId]) allComments[profileId] = [];

    allComments[profileId].push({ author: currentUser.name || "User", text: text, email: currentUser.email });
    syncDbSetItem(DB_COMMENTS_KEY, JSON.stringify(allComments));

    input.value = '';
    
    // Quick re-render of this clip's comment list without reloading entire feed
    const listEl = document.getElementById(`clip-comments-list-${profileId}`);
    if (listEl) {
        let commentsListHTML = allComments[profileId].map((c, index) => `
            <div class="comment-item clip-comment" id="clip-comment-${profileId}-${index}" ondblclick="deleteClipComment('${profileId}', ${index})">
                <strong>${c.author}</strong>: ${c.text}
            </div>
        `).join('');
        listEl.innerHTML = commentsListHTML;
    }
    
    // Update comment counter in sidebar
    renderClipsTab(); // Brute force simple re-render to catch everything!
    setTimeout(() => {
        // Keep it open
        document.getElementById(`clip-comments-${profileId}`).classList.remove('hidden');
    }, 50);
}

window.deleteClipComment = function (profileId, commentIndex) {
    let allComments = JSON.parse(localStorage.getItem(DB_COMMENTS_KEY) || '{}');
    if (!allComments[profileId]) return;
    
    const comment = allComments[profileId][commentIndex];
    if (comment.email === currentUser.email || comment.author === currentUser.name) {
        if(confirm("Delete this comment?")) {
            allComments[profileId].splice(commentIndex, 1);
            syncDbSetItem(DB_COMMENTS_KEY, JSON.stringify(allComments));
            
            showToast("Comment deleted.");
            
            // Re-render
            renderClipsTab();
            setTimeout(() => {
                document.getElementById(`clip-comments-${profileId}`).classList.remove('hidden');
            }, 50);
        }
    } else {
        showToast("You can only delete your own comments!");
    }
}

// === Interactions ===
window.handleAction = function (action, name) {
    if (action === 'comment') {
        toggleCommentSection(name);
    }
}

window.handleLike = function (targetId) {
    if (!currentUser) return;
    const allLikes = JSON.parse(localStorage.getItem(DB_LIKES_KEY) || '{}');
    if (!allLikes[targetId]) allLikes[targetId] = [];

    if (!allLikes[targetId].includes(currentUser.email)) {
        allLikes[targetId].push(currentUser.email);
        syncDbSetItem(DB_LIKES_KEY, JSON.stringify(allLikes));
        showToast('Profile Liked!');
        renderProfiles();
    } else {
        // Unlike if already liked
        allLikes[targetId] = allLikes[targetId].filter(email => email !== currentUser.email);
        syncDbSetItem(DB_LIKES_KEY, JSON.stringify(allLikes));
        showToast('Like removed');
        renderProfiles();
    }
}

window.handleBlock = function (targetId, targetName) {
    if (!currentUser) return;
    if (confirm(`Are you sure you want to block ${targetName}?`)) {
        const allBlocks = JSON.parse(localStorage.getItem(DB_BLOCKS_KEY) || '{}');
        if (!allBlocks[currentUser.email]) allBlocks[currentUser.email] = [];

        const stringId = String(targetId);
        if (!allBlocks[currentUser.email].includes(stringId)) {
            allBlocks[currentUser.email].push(stringId);
            syncDbSetItem(DB_BLOCKS_KEY, JSON.stringify(allBlocks));
            showToast(`${targetName} has been blocked.`);
            // Update all views to prune the blocked user
            renderProfiles();
            renderMatchesTab();
            renderMessagesTab();
        }
    }
}

window.showBlockedUsers = function () {
    const modal = document.getElementById('blocked-users-modal');
    const list = document.getElementById('blocked-users-list');
    list.innerHTML = '';

    const blockedIds = getBlockedUsers();

    if (blockedIds.length === 0) {
        list.innerHTML = '<p style="color:var(--text-muted); text-align:center;">No blocked users.</p>';
    } else {
        const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
        const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
        const combinedProfiles = [...mockProfiles, ...registeredProfiles];

        blockedIds.forEach(id => {
            const p = combinedProfiles.find(profile => String(profile.id) === id);
            if (!p) return;

            const item = document.createElement('div');
            item.className = 'glass-panel';
            item.style.display = 'flex';
            item.style.alignItems = 'center';
            item.style.justifyContent = 'space-between';
            item.style.padding = '10px';
            item.style.borderRadius = '10px';
            item.style.marginBottom = '10px';

            item.innerHTML = `
                <div style="display: flex; align-items: center; gap: 15px;">
                    <img src="${p.photo || 'https://via.placeholder.com/500x500.png?text=Avatar'}" style="width: 50px; height: 50px; border-radius: 50%; object-fit: cover;">
                    <span style="font-weight: 600;">${p.name}</span>
                </div>
                <button class="action-btn" onclick="handleUnblock('${p.id}', '${p.name}')" style="background: #e74c3c; color: white; border-radius: 8px; font-size: 0.9rem; padding: 8px 15px;">
                    Unblock
                </button>
            `;
            list.appendChild(item);
        });
    }

    // Close the dropdown before showing modal
    const dropdown = document.getElementById('profile-dropdown-menu');
    if (dropdown) dropdown.classList.add('hidden');
    modal.classList.remove('hidden');
}

window.closeBlockedUsersModal = function () {
    const modal = document.getElementById('blocked-users-modal');
    if (modal) modal.classList.add('hidden');
}

window.handleUnblock = function (targetId, targetName) {
    if (!currentUser) return;
    const allBlocks = JSON.parse(localStorage.getItem(DB_BLOCKS_KEY) || '{}');
    if (!allBlocks[currentUser.email]) return;

    const stringId = String(targetId);
    allBlocks[currentUser.email] = allBlocks[currentUser.email].filter(id => id !== stringId);
    syncDbSetItem(DB_BLOCKS_KEY, JSON.stringify(allBlocks));

    showToast(`${targetName} has been unblocked.`);

    // Re-render blocks modal and main UI
    showBlockedUsers();
    renderProfiles();
    renderMatchesTab();
    renderMessagesTab();
}

window.toggleCommentSection = function (name) {
    const el = document.getElementById(`comments-${name}`);
    if (el) {
        el.classList.toggle('hidden');
    }
}

window.submitComment = function (e, name) {
    e.preventDefault();
    const input = document.getElementById(`comment-input-${name}`);
    const text = input.value.trim();
    if (!text) return;

    let allComments = JSON.parse(localStorage.getItem(DB_COMMENTS_KEY) || '{}');
    if (!allComments[name]) allComments[name] = [];

    allComments[name].push({ author: currentUser.name || "User", text: text });
    syncDbSetItem(DB_COMMENTS_KEY, JSON.stringify(allComments));

    input.value = '';
    renderProfiles(); // Re-render to show new comment

    // Simulate other person receiving the notification
    showToast(`${name} received your message notification!`);

    // Keep comment section open after re-render
    setTimeout(() => {
        const el = document.getElementById(`comments-${name}`);
        if (el) el.classList.remove('hidden');
    }, 50);
}

// === Match Logic ===
window.handleMatchAction = function (name, actionType) {
    let allMatches = JSON.parse(localStorage.getItem(DB_MATCHES_KEY) || '{}');
    if (!allMatches[currentUser.email]) allMatches[currentUser.email] = {};

    if (actionType === 'request') {
        allMatches[currentUser.email][name] = 'requested';
        showToast(`Match request sent to ${name}!`);

        // Render right away to show the "Request Sent (Pending)..." button
        syncDbSetItem(DB_MATCHES_KEY, JSON.stringify(allMatches));
        renderProfiles();
        return;
    } else if (actionType === 'accept') {
        // Mutually Match
        allMatches[currentUser.email][name] = 'matched';
        if (!allMatches[name]) allMatches[name] = {};
        allMatches[name][currentUser.email] = 'matched';

        const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
        const mProfiles = typeof mockProfiles !== 'undefined' ? mockProfiles : [];
        const combinedProfiles = [...mProfiles, ...Object.values(allUsers).filter(u => u.name).map(u => ({ id: u.email, ...u }))];
        const targetProfile = combinedProfiles.find(p => p.id == name || p.name === name);

        let targetName = targetProfile ? targetProfile.name : name;

        // Cleanup pending flags
        syncDbSetItem(DB_MATCHES_KEY, JSON.stringify(allMatches));

        let dateIdeas = [
            "Coffee at 6 PM ☕",
            "Watching a movie 🎬",
            "Ice cream shop 🍦",
            "Sunset view point 🌅",
            "Street food snack 🍢",
            "Try a new restaurant 🍽️",
            "Playing a game 🎮"
        ];

        // Check if locations are near
        if (targetProfile && currentUser.location && targetProfile.location) {
            const loc1 = currentUser.location.toLowerCase().trim();
            const loc2 = targetProfile.location.toLowerCase().trim();
            if (loc1 === loc2 || loc1.includes(loc2) || loc2.includes(loc1)) {
                dateIdeas.unshift("Short walk (since you both are near!) 🚶");
            }
        }

        // Pick top 3 date ideas randomly
        const shuffled = dateIdeas.sort(() => 0.5 - Math.random());
        const selectedIdeas = shuffled.slice(0, 3);
        const ideasHtml = selectedIdeas.map(idea => `<div class="date-idea-chip">${idea}</div>`).join('');

        // Show celebratory modal
        const title = document.getElementById('modal-title');
        title.textContent = `You & ${targetName} matched!`;
        modalBody.innerHTML = `
            <p>You can now start a conversation.</p>
            <div class="date-ideas-container">
                <p style="font-size: 0.9rem; margin-bottom: 10px; color: var(--primary-color);"><strong>Perfect Date Suggestions:</strong></p>
                <div class="date-ideas-list">${ideasHtml}</div>
            </div>
            <button class="call-btn video-call" onclick="startCall('video', '${targetName}')"><i class="fa-solid fa-video"></i> Video Call</button>
            <button class="call-btn audio-call" onclick="startCall('audio', '${targetName}')"><i class="fa-solid fa-phone"></i> Audio Call</button>
            <button class="action-btn" onclick="openChatWith('${p.id || name}'); closeModalAction();" style="width:100%; border-radius: 15px;"><i class="fa-solid fa-message"></i> Send Message</button>
        `;
        interactionModal.classList.remove('hidden');
    } else if (actionType === 'reject') {
        // They requested us, we are deleting the request.
        if (allMatches[name]) {
            delete allMatches[name][currentUser.email];
        }
        showToast("Match request rejected.");
    }

    syncDbSetItem(DB_MATCHES_KEY, JSON.stringify(allMatches));
    renderProfiles(); // Re-render to update buttons
}

window.closeModalAction = function () {
    interactionModal.classList.add('hidden');
}

window.startCall = function (type, name) {
    if (!currentUser) return;

    // Find the target user's email ID from the mock or registered lists
    const allUsers = JSON.parse(localStorage.getItem(DB_USERS_KEY) || '{}');
    const registeredProfiles = Object.values(allUsers).map(u => ({ id: u.email, ...u }));
    const combinedProfiles = [...mockProfiles, ...registeredProfiles];

    // For startCall from matching/dashboard, name might be the ID directly, or the display name.
    // Try to resolve their ID
    let target = combinedProfiles.find(p => p.id === name || p.name === name);
    if (!target) return;

    // Persist the call to trigger the other tab
    const calls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
    calls[currentUser.email] = {
        caller: currentUser.email,
        callerName: currentUser.name,
        callerPhoto: currentUser.photo || 'https://via.placeholder.com/500x500.png?text=Avatar',
        receiver: target.id,
        receiverName: target.name,
        receiverPhoto: target.photo || 'https://via.placeholder.com/500x500.png?text=Avatar',
        status: 'calling', // 'calling', 'accepted', 'declined', 'ended'
        type: type // 'audio', 'video'
    };

    syncDbSetItem(DB_CALLS_KEY, JSON.stringify(calls));

    // Show local UI that we are calling
    showActiveCallModal(type, target.id, true);
    interactionModal.classList.add('hidden');
}

// --- Call UI Controllers ---
window.showIncomingCallModal = function (callerId, type) {
    const calls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
    const incomingCall = Object.values(calls).find(c => c.caller === callerId);
    if (!incomingCall) return;

    document.getElementById('incoming-caller-name').innerText = incomingCall.callerName;
    document.getElementById('incoming-call-type').innerText = type === 'video' ? 'Incoming Video Call...' : 'Incoming Audio Call...';

    document.getElementById('incoming-call-modal').classList.remove('hidden');

    // Auto-timeout after 30 seconds
    window.incomingCallTimeout = setTimeout(() => {
        declineCall(callerId);
    }, 30000);
}

let currentCallStream = null;

window.showActiveCallModal = function (type, peerId, isCalling = false) {
    // Hide incoming just in case
    document.getElementById('incoming-call-modal').classList.add('hidden');

    const calls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
    const activeCall = Object.values(calls).find(c => c.caller === currentUser.email || c.receiver === currentUser.email);

    if (activeCall) {
        const peerName = activeCall.caller === currentUser.email ? activeCall.receiverName : activeCall.callerName;
        const peerPhoto = activeCall.caller === currentUser.email ? activeCall.receiverPhoto : activeCall.callerPhoto;

        document.getElementById('active-call-name').innerText = isCalling ? `Calling ${peerName}...` : `In Call with ${peerName}`;
        document.getElementById('active-call-avatar').src = peerPhoto;
        document.getElementById('active-call-timer').innerText = isCalling ? 'Ringing...' : '00:00';

        // Manage Video UX
        const localVideo = document.getElementById('local-video');
        const remoteVideo = document.getElementById('remote-video');
        const infoDiv = document.getElementById('active-call-info');

        // We use the activeCall.type from storage just in case the parameter type is missing
        const callType = type || activeCall.type;

        if (callType === 'video') {
            localVideo.classList.remove('hidden');
            if (remoteVideo) remoteVideo.classList.remove('hidden');
            // We can optionally keep the avatar visible if we want, or hide it. We'll leave it visible behind the local video since we don't have a real remote stream to fill the background.

            if (!currentCallStream && navigator.mediaDevices) {
                navigator.mediaDevices.getUserMedia({ video: true, audio: true })
                    .then(stream => {
                        currentCallStream = stream;
                        localVideo.srcObject = stream;
                        // (Mocking) we don't inject the local stream to remote to avoid deep echoing, 
                        // we'll just let the background remain black/avatar.
                    })
                    .catch(err => {
                        console.error("Camera access denied or unavailable", err);
                        showToast("Camera access was denied.");
                    });
            }
        } else {
            localVideo.classList.add('hidden');
            if (remoteVideo) remoteVideo.classList.add('hidden');
            infoDiv.classList.remove('hidden');
        }

        if (!isCalling) {
            startCallTimer();
        }
    }
    document.getElementById('active-call-modal').classList.remove('hidden');
}

window.hideCallModals = function () {
    document.getElementById('incoming-call-modal').classList.add('hidden');
    document.getElementById('active-call-modal').classList.add('hidden');
    stopCallTimer();

    // Stop AV Streams 
    if (currentCallStream) {
        currentCallStream.getTracks().forEach(track => track.stop());
        const localVideo = document.getElementById('local-video');
        if (localVideo) localVideo.srcObject = null;
        currentCallStream = null;
    }
}

// --- Call Action Triggers ---
window.acceptCall = function () {
    if (window.incomingCallTimeout) clearTimeout(window.incomingCallTimeout);

    const calls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
    const incomingCallKey = Object.keys(calls).find(key => calls[key].receiver === currentUser.email && calls[key].status === 'calling');

    if (incomingCallKey) {
        calls[incomingCallKey].status = 'accepted';
        syncDbSetItem(DB_CALLS_KEY, JSON.stringify(calls));
        showActiveCallModal(calls[incomingCallKey].type, incomingCallKey, false);
    }
}

window.declineCall = function () {
    if (window.incomingCallTimeout) clearTimeout(window.incomingCallTimeout);

    const calls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
    const incomingCallKey = Object.keys(calls).find(key => calls[key].receiver === currentUser.email && calls[key].status === 'calling');

    if (incomingCallKey) {
        calls[incomingCallKey].status = 'declined';
        syncDbSetItem(DB_CALLS_KEY, JSON.stringify(calls));
        hideCallModals();
    }
}

window.endCall = function () {
    const calls = JSON.parse(localStorage.getItem(DB_CALLS_KEY) || '{}');
    // Find my active call
    const activeCallKey = Object.keys(calls).find(key => calls[key].caller === currentUser.email || calls[key].receiver === currentUser.email);

    if (activeCallKey) {
        calls[activeCallKey].status = 'ended';
        syncDbSetItem(DB_CALLS_KEY, JSON.stringify(calls));
        hideCallModals();
    }
}

// Timer Logic
let callTimerInterval;
let callSeconds = 0;
function startCallTimer() {
    stopCallTimer(); // reset
    callSeconds = 0;
    const timerDisplay = document.getElementById('active-call-timer');
    timerDisplay.innerText = '00:00';

    callTimerInterval = setInterval(() => {
        callSeconds++;
        const m = Math.floor(callSeconds / 60).toString().padStart(2, '0');
        const s = (callSeconds % 60).toString().padStart(2, '0');
        timerDisplay.innerText = `${m}:${s}`;
    }, 1000);
}
function stopCallTimer() {
    if (callTimerInterval) clearInterval(callTimerInterval);
}

// === Event Listeners Setup ===
function setupUIListeners() {
    // Navigation
    document.getElementById('to-signup').addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.classList.add('hidden');
        signupForm.classList.remove('hidden');
    });

    document.getElementById('to-login').addEventListener('click', (e) => {
        e.preventDefault();
        signupForm.classList.add('hidden');
        loginForm.classList.remove('hidden');
    });

    // Forgot Password Navigation
    document.getElementById('forgot-password-link')?.addEventListener('click', window.showForgotPassword);
    document.getElementById('back-to-login-link')?.addEventListener('click', window.showLogin);
    document.getElementById('back-to-login-from-reset')?.addEventListener('click', window.showLogin);

    // Form Submissions
    loginForm?.addEventListener('submit', handleLogin);
    signupForm?.addEventListener('submit', handleSignup);
    forgotPasswordForm?.addEventListener('submit', handleForgotPasswordVerify);
    resetPasswordForm?.addEventListener('submit', handlePasswordUpdate);
    profileForm?.addEventListener('submit', handleProfileSave);

    // Logout
    document.getElementById('logout-btn')?.addEventListener('click', handleLogout);

    // Search
    if (searchInput) {
        searchInput.addEventListener('input', renderProfiles);
    }

    // Modal Close
    closeModal.addEventListener('click', () => {
        interactionModal.classList.add('hidden');
    });

    // Close modal on outside click
    interactionModal.addEventListener('click', (e) => {
        if (e.target === interactionModal) {
            interactionModal.classList.add('hidden');
        }
    });
}

// Start
function init() {
    playStartupAnimation(() => {
        loadUserSession();
        setupCoreListeners();
        setupUIListeners();
    });
}
init();

function playStartupAnimation(onComplete) {
    const overlay = document.getElementById('startup-animation');
    const heart = document.getElementById('anim-heart');
    const text = document.getElementById('anim-text');

    if (!overlay) {
        if(onComplete) onComplete();
        return;
    }

    // Sequence timing
    // 0s: People slide in (CSS animation starts automatically)
    
    // 1.2s: Heart pops in
    setTimeout(() => {
        if (heart) {
            heart.classList.remove('hidden');
            heart.classList.add('show-heart');
        }
    }, 1200);

    // 1.8s: "Iccham" text fades in
    setTimeout(() => {
        if (text) {
            text.classList.remove('hidden');
            text.classList.add('show');
        }
    }, 1800);

    // 3.5s: Overlay fades out, invoke callback
    setTimeout(() => {
        overlay.classList.add('hidden');
        if (onComplete) onComplete();
        
        // Remove from DOM to prevent blocking clicks later
        setTimeout(() => overlay.remove(), 1000);
    }, 3800);
}
