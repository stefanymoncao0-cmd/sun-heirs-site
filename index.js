const express = require('express');
const session = require('cookie-session');
const axios = require('axios'); 
const path = require('path');
const app = express();

// ========================================
// CONFIGURAÃ‡Ã•ES DO ROBLOX OAUTH2
// ========================================
const ROBLOX_CLIENT_ID = '3697165620286093770'; 
const ROBLOX_CLIENT_SECRET = 'RBX--ST5PeDx6UeTQgz9kyS5_A7O1VuSw9gtzzJzmkvsY-9Hn9kOORXAeJd64B8Yqa3e';
const REDIRECT_URI = 'http://localhost:3000/auth/callback';
const MY_NICKNAME = "netinho7x";

// ========================================
// MIDDLEWARES DO EXPRESS
// ========================================
app.use(session({
    name: 'session',
    keys: ['chave_secreta_netin'], 
    maxAge: 24 * 60 * 60 * 1000 
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ========================================
// BANCO DE DADOS EM MEMÃ“RIA
// ========================================
let users = []; 
let tickets = [];
let news = [
    { 
        id: 1, 
        title: 'Bem-vindo ao Sun Heirs!', 
        date: '04/01/2026', 
        img: 'https://via.placeholder.com/400x150', 
        desc: 'Site oficial lanÃ§ado com sistema de tickets e suporte.', 
        fullContent: 'Este Ã© o lanÃ§amento oficial do site Sun Heirs Support!',
        link: '#' 
    }
];

let roles = [
    { 
        id: 0, 
        name: 'Jogador', 
        prefix: '', 
        color: '#888888', 
        perms: { 
            view_tickets: false, 
            close_tickets: false, 
            manage_users: false,
            manage_news: false,
            ban_users: false,
            manage_roles: false
        } 
    },
    { 
        id: 99, 
        name: 'Manager (Dono)', 
        prefix: 'OWNER', 
        color: '#9b59b6', 
        perms: { 
            view_tickets: true, 
            close_tickets: true, 
            manage_users: true,
            manage_news: true,
            ban_users: true,
            manage_roles: true
        } 
    }
];

// ========================================
// MIDDLEWARES DE SEGURANÃ‡A
// ========================================
function requireLogin(req, res, next) {
    if (!req.session.userId) return res.redirect('/');
    next();
}

function requireStaff(req, res, next) {
    const user = users.find(u => u.robloxId === req.session.userId);
    if(!user) return res.status(403).send("ACESSO NEGADO");
    
    const role = roles.find(r => r.id == user.roleId);
    
    if (!role || (!role.perms.view_tickets && !role.perms.manage_users && !role.perms.manage_news)) {
        return res.status(403).send("ACESSO NEGADO");
    }
    next();
}

function formatUsernameWithTag(username, roleId) {
    const role = roles.find(r => r.id == roleId);
    if(role && role.prefix) {
        return `${role.prefix} | ${username}`;
    }
    return username;
}

// ========================================
// ROTAS DE AUTENTICAÃ‡ÃƒO
// ========================================
app.get('/login', (req, res) => {
    const roboxUrl = `https://apis.roblox.com/oauth/v1/authorize?client_id=${ROBLOX_CLIENT_ID}&redirect_uri=${REDIRECT_URI}&scope=openid profile&response_type=code`;
    res.redirect(roboxUrl);
});

app.get('/auth/callback', async (req, res) => {
    const { code } = req.query;
    if (!code) return res.send("Erro: Sem cÃ³digo.");

    try {
        const tokenResponse = await axios.post('https://apis.roblox.com/oauth/v1/token', 
            new URLSearchParams({
                client_id: ROBLOX_CLIENT_ID,
                client_secret: ROBLOX_CLIENT_SECRET,
                grant_type: 'authorization_code',
                code: code,
                redirect_uri: REDIRECT_URI
            }));

        const accessToken = tokenResponse.data.access_token;
        const userResponse = await axios.get('https://apis.roblox.com/oauth/v1/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` }
        });

        const userData = userResponse.data;
        let user = users.find(u => u.robloxId === userData.sub);
        
        if (!user) {
            user = { 
                robloxId: userData.sub, 
                username: userData.preferred_username, 
                avatar: userData.picture,
                roleId: 0,
                loginDate: new Date().toISOString(),
                hasSeenIntro: false
            };
            users.push(user);
        } else {
            user.lastLogin = new Date().toISOString();
        }

        if(user.username.toLowerCase() === MY_NICKNAME.toLowerCase()) {
            user.roleId = 99; 
        }

        req.session.userId = user.robloxId;
        req.session.username = user.username;
        
        if (!user.hasSeenIntro) {
            user.hasSeenIntro = true;
            req.session.showWelcomeAnimation = true;
        }
        
        res.redirect('/');

    } catch (error) {
        console.error(error);
        res.send("Erro no login.");
    }
});

app.get('/logout', (req, res) => { 
    req.session = null; 
    res.redirect('/'); 
});

// ========================================
// ROTAS DAS PÃGINAS
// ========================================
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/dashboard', requireLogin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'dashboard.html')));
app.get('/admin', requireLogin, requireStaff, (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/ticket/:ticketId', requireLogin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'ticket-view.html')));
app.get('/my-tickets', requireLogin, (req, res) => res.sendFile(path.join(__dirname, 'public', 'my-tickets.html')));
app.get('/news/:newsId', (req, res) => res.sendFile(path.join(__dirname, 'public', 'news-view.html')));
app.get('/projects', (req, res) => res.sendFile(path.join(__dirname, 'public', 'projects.html')));

// ========================================
// API: USUÃRIO
// ========================================
app.get('/api/me', requireLogin, (req, res) => {
    const user = users.find(u => u.robloxId === req.session.userId);
    const role = roles.find(r => r.id == user.roleId) || roles[0];
    
    const showWelcomeAnimation = req.session.showWelcomeAnimation || false;
    req.session.showWelcomeAnimation = false;
    
    res.json({ 
        ...user, 
        displayName: formatUsernameWithTag(user.username, user.roleId),
        roleName: role.name, 
        roleColor: role.color, 
        rolePrefix: role.prefix,
        perms: role.perms,
        showWelcomeAnimation: showWelcomeAnimation
    });
});

app.get('/api/check-login', (req, res) => {
    if (!req.session || !req.session.userId) {
        return res.json({ loggedIn: false });
    }
    
    const user = users.find(u => u.robloxId === req.session.userId);
    if (!user) return res.json({ loggedIn: false });
    
    res.json({ loggedIn: true });
});

// ========================================
// API: TICKETS
// ========================================
app.get('/api/tickets', requireLogin, requireStaff, (req, res) => res.json(tickets));
app.get('/api/my-tickets', requireLogin, (req, res) => {
    res.json(tickets.filter(t => t.robloxId === req.session.userId));
});

app.get('/api/ticket/:id', requireLogin, (req, res) => {
    const ticket = tickets.find(t => t.id === req.params.id);
    if(!ticket) return res.status(404).json({ error: "Ticket nÃ£o encontrado" });
    
    const user = users.find(u => u.robloxId === req.session.userId);
    const role = roles.find(r => r.id == user.roleId);
    
    if(ticket.robloxId !== req.session.userId && (!role || !role.perms.view_tickets)) {
        return res.status(403).json({ error: "Sem permissÃ£o" });
    }
    
    res.json(ticket);
});

app.post('/api/tickets', requireLogin, (req, res) => {
    const user = users.find(u => u.robloxId === req.session.userId);
    const ticketId = 'T' + Date.now();
    
    const newTicket = {
        id: ticketId,
        displayId: '#' + Math.floor(Math.random() * 9000 + 1000),
        author: formatUsernameWithTag(user.username, user.roleId),
        robloxId: user.robloxId,
        authorAvatar: user.avatar,
        category: req.body.category,
        subject: req.body.subject,
        description: req.body.description,
        status: 'open',
        createdAt: new Date().toISOString(),
        messages: [{
            id: Date.now(),
            author: formatUsernameWithTag(user.username, user.roleId),
            robloxId: user.robloxId,
            avatar: user.avatar,
            content: req.body.description,
            timestamp: new Date().toISOString(),
            attachments: []
        }]
    };
    
    tickets.push(newTicket);
    res.redirect('/ticket/' + newTicket.id);
});

app.post('/api/ticket/:id/message', requireLogin, (req, res) => {
    const ticket = tickets.find(t => t.id === req.params.id);
    if(!ticket) return res.status(404).json({ error: "Ticket nÃ£o encontrado" });
    
    const user = users.find(u => u.robloxId === req.session.userId);
    const role = roles.find(r => r.id == user.roleId);
    
    if(ticket.robloxId !== req.session.userId && (!role || !role.perms.view_tickets)) {
        return res.status(403).json({ error: "Sem permissÃ£o" });
    }
    
    const newMessage = {
        id: Date.now(),
        author: formatUsernameWithTag(user.username, user.roleId),
        robloxId: user.robloxId,
        avatar: user.avatar,
        content: req.body.message,
        timestamp: new Date().toISOString(),
        attachments: req.body.attachments || []
    };
    
    if(!ticket.messages) ticket.messages = [];
    ticket.messages.push(newMessage);
    
    res.json({ success: true, message: newMessage });
});

app.post('/api/tickets/close', requireLogin, requireStaff, (req, res) => {
    const ticket = tickets.find(t => t.id === req.body.ticketId);
    if (ticket) { 
        ticket.status = 'closed';
        ticket.closedAt = new Date().toISOString();
        res.json({ success: true }); 
    } else { 
        res.status(404).json({ error: "Ticket nÃ£o encontrado" }); 
    }
});

// ========================================
// API: CARGOS
// ========================================
app.get('/api/roles', requireLogin, requireStaff, (req, res) => res.json(roles));

app.post('/api/roles', requireLogin, requireStaff, (req, res) => {
    const user = users.find(u => u.robloxId === req.session.userId);
    const role = roles.find(r => r.id == user.roleId);
    
    if(!role || !role.perms.manage_roles) {
        return res.status(403).json({ error: "Sem permissÃ£o" });
    }
    
    const { name, prefix, color, view_tickets, close_tickets, manage_users, manage_news, ban_users, manage_roles } = req.body;
    
    const newRole = {
        id: roles.length + 100,
        name, prefix: prefix || '', color,
        perms: {
            view_tickets: !!view_tickets,
            close_tickets: !!close_tickets,
            manage_users: !!manage_users,
            manage_news: !!manage_news,
            ban_users: !!ban_users,
            manage_roles: !!manage_roles
        }
    };
    
    roles.push(newRole);
    res.json({ success: true, role: newRole });
});

app.post('/api/roles/edit', requireLogin, requireStaff, (req, res) => {
    const user = users.find(u => u.robloxId === req.session.userId);
    const userRole = roles.find(r => r.id == user.roleId);
    
    if(!userRole || !userRole.perms.manage_roles) {
        return res.status(403).json({ error: "Sem permissÃ£o" });
    }
    
    const roleToEdit = roles.find(r => r.id == req.body.roleId);
    if(!roleToEdit) return res.status(404).json({ error: "Cargo nÃ£o encontrado" });
    if(roleToEdit.id === 0 || roleToEdit.id === 99) {
        return res.status(403).json({ error: "NÃ£o pode editar cargos padrÃ£o" });
    }
    
    const { name, prefix, color, view_tickets, close_tickets, manage_users, manage_news, ban_users, manage_roles } = req.body;
    
    roleToEdit.name = name || roleToEdit.name;
    roleToEdit.prefix = prefix !== undefined ? prefix : roleToEdit.prefix;
    roleToEdit.color = color || roleToEdit.color;
    roleToEdit.perms = {
        view_tickets: !!view_tickets,
        close_tickets: !!close_tickets,
        manage_users: !!manage_users,
        manage_news: !!manage_news,
        ban_users: !!ban_users,
        manage_roles: !!manage_roles
    };
    
    res.json({ success: true, role: roleToEdit });
});

app.post('/api/roles/delete', requireLogin, requireStaff, (req, res) => {
    const user = users.find(u => u.robloxId === req.session.userId);
    const userRole = roles.find(r => r.id == user.roleId);
    
    if(!userRole || !userRole.perms.manage_roles) {
        return res.status(403).json({ error: "Sem permissÃ£o" });
    }
    
    const roleId = parseInt(req.body.roleId);
    if(roleId === 0 || roleId === 99) {
        return res.status(403).json({ error: "NÃ£o pode deletar cargos padrÃ£o" });
    }
    
    const roleIndex = roles.findIndex(r => r.id == roleId);
    if(roleIndex === -1) return res.status(404).json({ error: "Cargo nÃ£o encontrado" });
    
    roles.splice(roleIndex, 1);
    users.forEach(u => { if(u.roleId === roleId) u.roleId = 0; });
    
    res.json({ success: true });
});

// ========================================
// API: USUÃRIOS
// ========================================
app.get('/api/users', requireLogin, requireStaff, (req, res) => {
    res.json(users.map(u => ({
        ...u,
        displayName: formatUsernameWithTag(u.username, u.roleId)
    })));
});

app.get('/api/users/all', requireLogin, requireStaff, (req, res) => {
    res.json(users.map(u => {
        const userRole = roles.find(r => r.id == u.roleId) || roles[0];
        return {
            ...u,
            displayName: formatUsernameWithTag(u.username, u.roleId),
            roleName: userRole.name,
            roleColor: userRole.color
        };
    }));
});

app.post('/api/users/promote', requireLogin, requireStaff, (req, res) => {
    const user = users.find(u => u.robloxId == req.body.targetId);
    if(user) {
        user.roleId = parseInt(req.body.newRole);
        res.json({ success: true });
    } else {
        res.status(404).json({ error: "UsuÃ¡rio nÃ£o encontrado" });
    }
});

// ========================================
// API: NOTÃCIAS
// ========================================
app.get('/api/news', (req, res) => res.json(news));

app.get('/api/news/:id', (req, res) => {
    const newsItem = news.find(n => n.id == req.params.id);
    if(!newsItem) return res.status(404).json({ error: "NotÃ­cia nÃ£o encontrada" });
    res.json(newsItem);
});

app.post('/api/news', requireLogin, requireStaff, (req, res) => {
    const newPost = { 
        id: Date.now(), 
        date: new Date().toLocaleDateString('pt-BR'), 
        title: req.body.title,
        img: req.body.img,
        desc: req.body.desc,
        fullContent: req.body.fullContent || req.body.desc,
        link: '#news-' + Date.now()
    };
    news.unshift(newPost);
    res.json({ success: true, news: newPost });
});

app.post('/api/news/delete', requireLogin, requireStaff, (req, res) => {
    news = news.filter(n => n.id != req.body.id);
    res.json({ success: true });
});

// ========================================
// INICIAR SERVIDOR
// ========================================
app.listen(3000, () => console.log('âœ… Server Online: http://localhost:3000'));