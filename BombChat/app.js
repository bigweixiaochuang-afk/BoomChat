const SERVER_URL = '';

class BombChat {
    constructor() {
        this.myId = this.generateUserId();
        this.contacts = this.loadContacts();
        this.currentContact = null;
        this.messages = {};
        this.audioContext = null;
        this.socket = null;
        this.isConnected = false;
        
        this.init();
    }

    generateUserId() {
        let id = localStorage.getItem('bombchat_user_id');
        if (!id) {
            id = Math.floor(10000000 + Math.random() * 90000000).toString();
            localStorage.setItem('bombchat_user_id', id);
        }
        return id;
    }

    loadContacts() {
        const saved = localStorage.getItem('bombchat_contacts');
        return saved ? JSON.parse(saved) : [];
    }

    saveContacts() {
        localStorage.setItem('bombchat_contacts', JSON.stringify(this.contacts));
    }

    loadMessages(contactId) {
        const saved = localStorage.getItem(`bombchat_messages_${contactId}`);
        return saved ? JSON.parse(saved) : [];
    }

    saveMessages(contactId) {
        localStorage.setItem(`bombchat_messages_${contactId}`, JSON.stringify(this.messages[contactId]));
    }

    init() {
        this.renderUserId();
        this.connectSocket();
        this.renderContactList();
        this.bindEvents();
        
        if (this.contacts.length > 0) {
            this.selectContact(this.contacts[0]);
        }
    }

    connectSocket() {
        const protocol = window.location.protocol;
        const hostname = window.location.hostname;
        const port = window.location.port;
        const socketUrl = port ? `${protocol}//${hostname}:${port}` : `${protocol}//${hostname}`;
        this.socket = SERVER_URL ? io(SERVER_URL) : io(socketUrl);
        
        this.socket.on('connect', () => {
            console.log('连接成功');
            this.isConnected = true;
            this.socket.emit('login', this.myId);
        });

        this.socket.on('disconnect', () => {
            console.log('连接断开');
            this.isConnected = false;
        });

        this.socket.on('new_message', (msg) => {
            this.handleIncomingMessage(msg);
        });

        this.socket.on('new_bomb', (msg) => {
            this.handleIncomingBomb(msg);
        });

        this.socket.on('messages_history', (history) => {
            console.log('历史消息:', history);
        });

        this.socket.on('connect_error', (error) => {
            console.error('连接错误:', error);
        });
    }

    renderUserId() {
        document.getElementById('myId').textContent = this.myId;
    }

    renderContactList() {
        const list = document.getElementById('contactList');
        
        if (this.contacts.length === 0) {
            list.innerHTML = `
                <div class="contact-item">
                    <div class="avatar">👤</div>
                    <div class="info">
                        <div class="name">暂无联系人</div>
                        <div class="last-msg">添加ID开始聊天</div>
                    </div>
                </div>
            `;
            return;
        }

        list.innerHTML = this.contacts.map(contact => `
            <div class="contact-item ${this.currentContact?.id === contact.id ? 'active' : ''}" data-id="${contact.id}">
                <div class="avatar">${contact.avatar}</div>
                <div class="info">
                    <div class="name">${contact.name}</div>
                    <div class="last-msg">${this.getLastMessage(contact.id)}</div>
                </div>
            </div>
        `).join('');
    }

    getLastMessage(contactId) {
        const msgs = this.messages[contactId] || [];
        if (msgs.length === 0) return '点击发送消息...';
        const last = msgs[msgs.length - 1];
        if (last.type === 'bomb') return '💣 炸弹消息';
        return last.content.length > 20 ? last.content.substr(0, 20) + '...' : last.content;
    }

    bindEvents() {
        document.getElementById('copyBtn').addEventListener('click', () => this.copyUserId());
        document.getElementById('addContactBtn').addEventListener('click', () => this.addContact());
        document.getElementById('sendBtn').addEventListener('click', () => this.sendMessage());
        document.getElementById('messageInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.sendMessage();
        });
        document.getElementById('bombBtn').addEventListener('click', () => this.sendBomb());
        
        document.getElementById('contactList').addEventListener('click', (e) => {
            const item = e.target.closest('.contact-item');
            if (item) {
                const contactId = item.dataset.id;
                const contact = this.contacts.find(c => c.id === contactId);
                if (contact) this.selectContact(contact);
            }
        });
    }

    copyUserId() {
        navigator.clipboard.writeText(this.myId).then(() => {
            const btn = document.getElementById('copyBtn');
            const original = btn.textContent;
            btn.textContent = '已复制';
            setTimeout(() => btn.textContent = original, 2000);
        });
    }

    addContact() {
        const input = document.getElementById('contactIdInput');
        const contactId = input.value.trim();
        
        if (!contactId) {
            alert('请输入联系人ID');
            return;
        }
        
        if (contactId === this.myId) {
            alert('不能添加自己');
            return;
        }
        
        if (this.contacts.some(c => c.id === contactId)) {
            alert('该联系人已存在');
            return;
        }
        
        const newContact = {
            id: contactId,
            name: `用户${contactId.slice(-4)}`,
            avatar: ['👤', '👨', '👩', '👴', '👵', '🧑', '👨‍💼', '👩‍💼'][Math.floor(Math.random() * 8)]
        };
        
        this.contacts.push(newContact);
        this.saveContacts();
        this.renderContactList();
        input.value = '';
        
        this.selectContact(newContact);
    }

    selectContact(contact) {
        this.currentContact = contact;
        document.getElementById('currentContactName').textContent = contact.name;
        this.messages[contact.id] = this.messages[contact.id] || this.loadMessages(contact.id);
        this.renderMessages();
        this.renderContactList();
    }

    renderMessages() {
        const list = document.getElementById('messageList');
        const msgs = this.messages[this.currentContact.id] || [];
        
        if (msgs.length === 0) {
            list.innerHTML = `
                <div class="welcome-msg">
                    <p>欢迎使用炸弹聊天！</p>
                    <p>给 ${this.currentContact.name} 发送文字消息，或者点击下方的红色炸弹按钮发送炸弹！</p>
                </div>
            `;
            return;
        }
        
        list.innerHTML = msgs.map(msg => {
            if (msg.type === 'bomb') {
                return `<div class="message bomb">💣 炸弹消息 - ${msg.time}</div>`;
            }
            return `
                <div class="message ${msg.sent ? 'sent' : 'received'}">
                    ${msg.content}
                    <div style="font-size: 10px; opacity: 0.6; margin-top: 4px; text-align: right;">${msg.time}</div>
                </div>
            `;
        }).join('');
        
        list.scrollTop = list.scrollHeight;
    }

    sendMessage() {
        const input = document.getElementById('messageInput');
        const content = input.value.trim();
        
        if (!content || !this.currentContact) return;
        
        const msg = {
            id: Date.now(),
            content,
            type: 'text',
            sent: true,
            time: this.formatTime(new Date())
        };
        
        this.messages[this.currentContact.id].push(msg);
        this.saveMessages(this.currentContact.id);
        this.renderMessages();
        input.value = '';
        
        if (this.isConnected && this.socket) {
            this.socket.emit('send_message', {
                from: this.myId,
                to: this.currentContact.id,
                content,
                type: 'text'
            });
        } else {
            alert('网络未连接，消息暂存本地');
        }
    }

    sendBomb() {
        if (!this.currentContact) return;
        
        const msg = {
            id: Date.now(),
            content: 'bomb',
            type: 'bomb',
            sent: true,
            time: this.formatTime(new Date())
        };
        
        this.messages[this.currentContact.id].push(msg);
        this.saveMessages(this.currentContact.id);
        this.renderMessages();
        
        if (this.isConnected && this.socket) {
            this.socket.emit('send_bomb', {
                from: this.myId,
                to: this.currentContact.id
            });
        } else {
            alert('网络未连接，炸弹暂存本地');
        }
    }

    handleIncomingMessage(msg) {
        const contactId = msg.from;
        let contact = this.contacts.find(c => c.id === contactId);
        
        if (!contact) {
            contact = {
                id: contactId,
                name: `用户${contactId.slice(-4)}`,
                avatar: ['👤', '👨', '👩', '👴', '👵', '🧑', '👨‍💼', '👩‍💼'][Math.floor(Math.random() * 8)]
            };
            this.contacts.push(contact);
            this.saveContacts();
        }
        
        this.messages[contactId] = this.messages[contactId] || this.loadMessages(contactId);
        
        const receivedMsg = {
            id: msg.id,
            content: msg.content,
            type: msg.type,
            sent: false,
            time: msg.time
        };
        
        this.messages[contactId].push(receivedMsg);
        this.saveMessages(contactId);
        
        this.renderContactList();
        
        if (this.currentContact?.id === contactId) {
            this.renderMessages();
        }
        
        this.playNotificationSound();
        
        alert(`收到来自 ${contact.name} 的消息！`);
    }

    handleIncomingBomb(msg) {
        const contactId = msg.from;
        let contact = this.contacts.find(c => c.id === contactId);
        
        if (!contact) {
            contact = {
                id: contactId,
                name: `用户${contactId.slice(-4)}`,
                avatar: ['👤', '👨', '👩', '👴', '👵', '🧑', '👨‍💼', '👩‍💼'][Math.floor(Math.random() * 8)]
            };
            this.contacts.push(contact);
            this.saveContacts();
        }
        
        this.messages[contactId] = this.messages[contactId] || this.loadMessages(contactId);
        
        const receivedMsg = {
            id: msg.id,
            content: 'bomb',
            type: 'bomb',
            sent: false,
            time: msg.time
        };
        
        this.messages[contactId].push(receivedMsg);
        this.saveMessages(contactId);
        
        this.renderContactList();
        
        if (this.currentContact?.id === contactId) {
            this.renderMessages();
        }
        
        this.showBombEffect();
    }

    formatTime(date) {
        return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    }

    showBombEffect() {
        const overlay = document.getElementById('bombOverlay');
        overlay.classList.remove('hidden');
        overlay.classList.add('show');
        
        this.triggerVibration();
        this.playExplosionSound();
        
        setTimeout(() => {
            overlay.classList.remove('show');
            setTimeout(() => {
                overlay.classList.add('hidden');
            }, 500);
        }, 2000);
    }

    triggerVibration() {
        if ('vibrate' in navigator) {
            navigator.vibrate([
                200, 100, 200, 100, 200, 100, 500, 200, 100, 200, 100, 200
            ]);
        }
    }

    playNotificationSound() {
        this.initAudioContext();
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.5);
        
        oscillator.start(this.audioContext.currentTime);
        oscillator.stop(this.audioContext.currentTime + 0.5);
    }

    playExplosionSound() {
        this.initAudioContext();
        
        const bufferSize = this.audioContext.sampleRate * 1;
        const buffer = this.audioContext.createBuffer(1, bufferSize, this.audioContext.sampleRate);
        const data = buffer.getChannelData(0);
        
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.audioContext.sampleRate * 0.1));
        }
        
        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        
        const gainNode = this.audioContext.createGain();
        gainNode.gain.setValueAtTime(0.5, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 1);
        
        source.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        source.start();
        
        setTimeout(() => {
            const oscillator = this.audioContext.createOscillator();
            const oscGain = this.audioContext.createGain();
            
            oscillator.connect(oscGain);
            oscGain.connect(this.audioContext.destination);
            
            oscillator.frequency.setValueAtTime(100, this.audioContext.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(10, this.audioContext.currentTime + 0.5);
            oscillator.type = 'sawtooth';
            
            oscGain.gain.setValueAtTime(0.3, this.audioContext.currentTime);
            oscGain.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.5);
            
            oscillator.start(this.audioContext.currentTime);
            oscillator.stop(this.audioContext.currentTime + 0.5);
        }, 100);
    }

    initAudioContext() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new BombChat();
});