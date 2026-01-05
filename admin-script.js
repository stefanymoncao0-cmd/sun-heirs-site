let currentTicketId = null;
let allRoles = [];
let allUsers = [];
let currentUserPerms = {};

// Carrega dados do admin
fetch('/api/me')
    .then(res => res.json())
    .then(user => {
        document.getElementById('adminName').innerText = user.displayName || user.username;
        if(user.avatar) document.getElementById('adminAvatar').src = user.avatar;
        document.getElementById('adminRole').innerText = user.roleName || 'STAFF';
        
        currentUserPerms = user.perms || {};
        
        // Esconde opções sem permissão
        if(!currentUserPerms.manage_roles) {
            const rolesMenuItem = document.querySelector('.menu-item[onclick*="sec-roles"]');
            if(rolesMenuItem) rolesMenuItem.style.display = 'none';
        }
        
        loadOverview();
    })
    .catch(err => console.error('Erro ao carregar perfil:', err));

// Navegação entre seções
function showSection(sectionId, menuItem) {
    document.querySelectorAll('.content-section').forEach(sec => {
        sec.style.display = 'none';
    });
    
    document.querySelectorAll('.menu-item').forEach(item => {
        item.classList.remove('active');
    });
    
    document.getElementById(sectionId).style.display = 'block';
    
    if(menuItem) menuItem.classList.add('active');
    
    if(sectionId === 'sec-overview') loadOverview();
    if(sectionId === 'sec-tickets') loadTickets();
    if(sectionId === 'sec-users') loadUsers();
    if(sectionId === 'sec-roles') loadRoles();
    if(sectionId === 'sec-all-users') loadAllUsers();
    if(sectionId === 'sec-news') loadNews();
}

// Visão Geral
function loadOverview() {
    Promise.all([
        fetch('/api/users/all').then(res => res.json()),
        fetch('/api/tickets').then(res => res.json()),
        fetch('/api/roles').then(res => res.json())
    ])
    .then(([users, tickets, roles]) => {
        allRoles = roles;
        
        // Estatísticas
        document.getElementById('totalUsers').innerText = users.length;
        document.getElementById('openTickets').innerText = tickets.filter(t => t.status === 'open').length;
        document.getElementById('closedTickets').innerText = tickets.filter(t => t.status === 'closed').length;
        document.getElementById('totalRoles').innerText = roles.length;
        
        // Últimos 5 usuários registrados
        const tbody = document.getElementById('recent-users-body');
        tbody.innerHTML = '';
        
        const recentUsers = users
            .sort((a, b) => new Date(b.loginDate || 0) - new Date(a.loginDate || 0))
            .slice(0, 5);
        
        if(recentUsers.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#888;">Nenhum usuário registrado ainda.</td></tr>';
            return;
        }
        
        recentUsers.forEach(user => {
            const loginDate = user.loginDate ? new Date(user.loginDate).toLocaleString('pt-BR') : 'N/A';
            
            tbody.innerHTML += `
                <tr>
                    <td><img src="${user.avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover; border:2px solid #9b59b6;"></td>
                    <td>${user.displayName || user.username}</td>
                    <td><span style="color:${user.roleColor}; font-weight:bold;">${user.roleName}</span></td>
                    <td>${loginDate}</td>
                </tr>
            `;
        });
    })
    .catch(err => console.error('Erro ao carregar overview:', err));
}

// Sistema de Tickets
function loadTickets() {
    fetch('/api/tickets')
        .then(res => res.json())
        .then(tickets => {
            const tbody = document.getElementById('ticket-body');
            tbody.innerHTML = '';
            
            if(tickets.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#888;">Nenhum ticket aberto no momento.</td></tr>';
                return;
            }
            
            tickets.forEach(ticket => {
                const statusClass = ticket.status === 'open' ? 'status-open' : 'status-closed';
                const statusText = ticket.status === 'open' ? 'ABERTO' : 'FECHADO';
                const displayId = ticket.displayId || ticket.id;
                
                tbody.innerHTML += `
                    <tr>
                        <td>${displayId}</td>
                        <td>${ticket.subject}</td>
                        <td>${ticket.author}</td>
                        <td><span class="${statusClass}">${statusText}</span></td>
                        <td>
                            <button class="btn-red" onclick="window.location.href='/ticket/${ticket.id}'" style="margin-right:5px;">VER</button>
                            ${ticket.status === 'open' && currentUserPerms.close_tickets ? 
                                `<button class="btn-red" onclick="closeTicketDirect('${ticket.id}')">FECHAR</button>` 
                                : ''}
                        </td>
                    </tr>
                `;
            });
        })
        .catch(err => console.error('Erro ao carregar tickets:', err));
}

function closeTicketDirect(ticketId) {
    if(!confirm('Tem certeza que deseja fechar este ticket?')) return;
    
    fetch('/api/tickets/close', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ ticketId })
    })
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            alert('Ticket fechado com sucesso!');
            loadTickets();
        }
    })
    .catch(err => console.error('Erro ao fechar ticket:', err));
}

// Sistema de Usuários e Equipe
function loadUsers() {
    fetch('/api/roles')
        .then(res => res.json())
        .then(roles => {
            allRoles = roles;
            return fetch('/api/users');
        })
        .then(res => res.json())
        .then(users => {
            allUsers = users;
            const tbody = document.getElementById('users-body');
            tbody.innerHTML = '';
            
            users.forEach(user => {
                const userRole = allRoles.find(r => r.id == user.roleId) || allRoles[0];
                
                tbody.innerHTML += `
                    <tr>
                        <td><img src="${user.avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover; border:2px solid #9b59b6;"></td>
                        <td>${user.displayName || user.username}</td>
                        <td><span style="color:${userRole.color}; font-weight:bold;">${userRole.name}</span></td>
                        <td>
                            ${currentUserPerms.manage_users ? `
                                <select onchange="promoteUser('${user.robloxId}', this.value)" style="padding:8px; background:#000; color:#fff; border:1px solid #444; border-radius:5px;">
                                    ${allRoles.map(r => `
                                        <option value="${r.id}" ${r.id == user.roleId ? 'selected' : ''}>
                                            ${r.name}
                                        </option>
                                    `).join('')}
                                </select>
                            ` : `<span style="color:#888;">Sem permissão</span>`}
                        </td>
                    </tr>
                `;
            });
        })
        .catch(err => console.error('Erro ao carregar usuários:', err));
}

function promoteUser(targetId, newRoleId) {
    if(!currentUserPerms.manage_users) {
        alert('Você não tem permissão para gerenciar usuários!');
        return;
    }
    
    fetch('/api/users/promote', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ targetId, newRole: newRoleId })
    })
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            alert('Cargo atualizado!');
            loadUsers();
            loadOverview();
        }
    })
    .catch(err => console.error('Erro ao promover:', err));
}

// Sistema de Cargos
function loadRoles() {
    fetch('/api/roles')
        .then(res => res.json())
        .then(roles => {
            allRoles = roles;
            const container = document.getElementById('roles-container');
            container.innerHTML = '';
            
            if(roles.length === 0) {
                container.innerHTML = '<p style="text-align:center; color:#888;">Nenhum cargo criado.</p>';
                return;
            }
            
            roles.forEach(role => {
                const isSystemRole = role.id === 0 || role.id === 99;
                
                const permsHtml = `
                    <div class="role-perms">
                        <div class="perm-item ${role.perms.view_tickets ? 'perm-active' : 'perm-inactive'}">
                            ${role.perms.view_tickets ? '✓' : '✗'} Ver Tickets
                        </div>
                        <div class="perm-item ${role.perms.close_tickets ? 'perm-active' : 'perm-inactive'}">
                            ${role.perms.close_tickets ? '✓' : '✗'} Fechar Tickets
                        </div>
                        <div class="perm-item ${role.perms.manage_news ? 'perm-active' : 'perm-inactive'}">
                            ${role.perms.manage_news ? '✓' : '✗'} Postar Notícias
                        </div>
                        <div class="perm-item ${role.perms.ban_users ? 'perm-active' : 'perm-inactive'}">
                            ${role.perms.ban_users ? '✓' : '✗'} Banir Usuários
                        </div>
                        <div class="perm-item ${role.perms.manage_users ? 'perm-active' : 'perm-inactive'}">
                            ${role.perms.manage_users ? '✓' : '✗'} Gerenciar Equipe
                        </div>
                        <div class="perm-item ${role.perms.manage_roles ? 'perm-active' : 'perm-inactive'}">
                            ${role.perms.manage_roles ? '✓' : '✗'} Gerenciar Cargos
                        </div>
                    </div>
                `;
                
                container.innerHTML += `
                    <div class="role-card">
                        <div class="role-header">
                            <div>
                                <div class="role-name" style="color:${role.color};">
                                    ${role.prefix ? `[${role.prefix}]` : ''} ${role.name}
                                </div>
                                <div style="font-size:0.85rem; color:#888; margin-top:5px;">
                                    ID: ${role.id} ${isSystemRole ? '(Sistema - Não editável)' : ''}
                                </div>
                            </div>
                            <div>
                                ${!isSystemRole && currentUserPerms.manage_roles ? `
                                    <button class="btn-yellow" onclick="openEditRole(${role.id})">EDITAR</button>
                                    <button class="btn-red" onclick="deleteRole(${role.id})">DELETAR</button>
                                ` : ''}
                            </div>
                        </div>
                        ${permsHtml}
                    </div>
                `;
            });
        })
        .catch(err => console.error('Erro ao carregar cargos:', err));
}

function closeRoleModal() {
    document.getElementById('roleModal').style.display = 'none';
    document.getElementById('roleName').value = '';
    document.getElementById('rolePrefix').value = '';
    document.getElementById('roleColor').value = '#ffffff';
    document.querySelectorAll('#roleModal input[type="checkbox"]').forEach(cb => cb.checked = false);
}

function createRoleAction() {
    if(!currentUserPerms.manage_roles) {
        alert('Você não tem permissão para criar cargos!');
        return;
    }
    
    const roleName = document.getElementById('roleName').value;
    const rolePrefix = document.getElementById('rolePrefix').value;
    const roleColor = document.getElementById('roleColor').value;
    
    if(!roleName) {
        alert('Preencha o nome do cargo!');
        return;
    }
    
    const perms = {
        view_tickets: document.getElementById('permView').checked,
        close_tickets: document.getElementById('permClose').checked,
        manage_users: document.getElementById('permUsers').checked,
        manage_news: document.getElementById('permNews').checked,
        ban_users: document.getElementById('permBan').checked,
        manage_roles: document.getElementById('permRoles').checked
    };
    
    fetch('/api/roles', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            name: roleName,
            prefix: rolePrefix,
            color: roleColor,
            ...perms
        })
    })
    .then(res => {
        if(!res.ok) {
            return res.json().then(err => { throw new Error(err.error); });
        }
        return res.json();
    })
    .then(data => {
        if(data.success) {
            alert('Cargo criado com sucesso!');
            closeRoleModal();
            loadRoles();
            loadOverview();
        }
    })
    .catch(err => {
        console.error('Erro ao criar cargo:', err);
        alert(err.message);
    });
}

function openEditRole(roleId) {
    const role = allRoles.find(r => r.id === roleId);
    if(!role) return;
    
    document.getElementById('editRoleId').value = role.id;
    document.getElementById('editRoleName').value = role.name;
    document.getElementById('editRolePrefix').value = role.prefix;
    document.getElementById('editRoleColor').value = role.color;
    
    document.getElementById('editPermView').checked = role.perms.view_tickets;
    document.getElementById('editPermClose').checked = role.perms.close_tickets;
    document.getElementById('editPermNews').checked = role.perms.manage_news;
    document.getElementById('editPermBan').checked = role.perms.ban_users;
    document.getElementById('editPermUsers').checked = role.perms.manage_users;
    document.getElementById('editPermRoles').checked = role.perms.manage_roles;
    
    document.getElementById('editRoleModal').style.display = 'flex';
}

function closeEditRoleModal() {
    document.getElementById('editRoleModal').style.display = 'none';
}

function saveEditRole() {
    if(!currentUserPerms.manage_roles) {
        alert('Você não tem permissão para editar cargos!');
        return;
    }
    
    const roleId = parseInt(document.getElementById('editRoleId').value);
    const roleName = document.getElementById('editRoleName').value;
    const rolePrefix = document.getElementById('editRolePrefix').value;
    const roleColor = document.getElementById('editRoleColor').value;
    
    if(!roleName) {
        alert('Preencha o nome do cargo!');
        return;
    }
    
    const perms = {
        view_tickets: document.getElementById('editPermView').checked,
        close_tickets: document.getElementById('editPermClose').checked,
        manage_users: document.getElementById('editPermUsers').checked,
        manage_news: document.getElementById('editPermNews').checked,
        ban_users: document.getElementById('editPermBan').checked,
        manage_roles: document.getElementById('editPermRoles').checked
    };
    
    fetch('/api/roles/edit', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            roleId: roleId,
            name: roleName,
            prefix: rolePrefix,
            color: roleColor,
            ...perms
        })
    })
    .then(res => {
        if(!res.ok) {
            return res.json().then(err => { throw new Error(err.error); });
        }
        return res.json();
    })
    .then(data => {
        if(data.success) {
            alert('Cargo atualizado com sucesso!');
            closeEditRoleModal();
            loadRoles();
            loadUsers();
            loadOverview();
        }
    })
    .catch(err => {
        console.error('Erro ao editar cargo:', err);
        alert(err.message);
    });
}

function deleteRole(roleId) {
    if(!currentUserPerms.manage_roles) {
        alert('Você não tem permissão para deletar cargos!');
        return;
    }
    
    if(!confirm('Tem certeza que deseja deletar este cargo? Todos os usuários com este cargo serão rebaixados para "Jogador".')) {
        return;
    }
    
    fetch('/api/roles/delete', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ roleId })
    })
    .then(res => {
        if(!res.ok) {
            return res.json().then(err => { throw new Error(err.error); });
        }
        return res.json();
    })
    .then(data => {
        if(data.success) {
            alert('Cargo deletado com sucesso!');
            loadRoles();
            loadUsers();
            loadOverview();
        }
    })
    .catch(err => {
        console.error('Erro ao deletar cargo:', err);
        alert(err.message);
    });
}

// Todos os Usuários
function loadAllUsers() {
    fetch('/api/users/all')
        .then(res => res.json())
        .then(users => {
            const tbody = document.getElementById('all-users-body');
            tbody.innerHTML = '';
            
            if(users.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#888;">Nenhum usuário registrado ainda.</td></tr>';
                return;
            }
            
            users.sort((a, b) => new Date(b.loginDate || 0) - new Date(a.loginDate || 0));
            
            users.forEach(user => {
                const loginDate = user.loginDate ? new Date(user.loginDate).toLocaleString('pt-BR') : 'N/A';
                const lastLogin = user.lastLogin ? new Date(user.lastLogin).toLocaleString('pt-BR') : loginDate;
                
                const badge = user.roleId === 99 ? '<span class="user-badge badge-owner">OWNER</span>' :
                             (user.roleId > 0 ? '<span class="user-badge badge-staff">STAFF</span>' : '');
                
                tbody.innerHTML += `
                    <tr>
                        <td><img src="${user.avatar}" style="width:40px; height:40px; border-radius:50%; object-fit:cover; border:2px solid #9b59b6;"></td>
                        <td>${user.displayName || user.username} ${badge}</td>
                        <td><span style="color:${user.roleColor}; font-weight:bold;">${user.roleName}</span></td>
                        <td>${loginDate}</td>
                        <td>${lastLogin}</td>
                    </tr>
                `;
            });
        })
        .catch(err => console.error('Erro ao carregar usuários:', err));
}

// Sistema de Notícias
function loadNews() {
    fetch('/api/news')
        .then(res => res.json())
        .then(news => {
            const tbody = document.getElementById('news-body');
            tbody.innerHTML = '';
            
            if(news.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; color:#888;">Nenhuma notícia publicada.</td></tr>';
                return;
            }
            
            news.forEach(n => {
                tbody.innerHTML += `
                    <tr>
                        <td>${n.date}</td>
                        <td>${n.title}</td>
                        <td>
                            ${currentUserPerms.manage_news ? 
                                `<button class="btn-red" onclick="deleteNews(${n.id})">DELETAR</button>` : 
                                '<span style="color:#888;">Sem permissão</span>'}
                        </td>
                    </tr>
                `;
            });
        })
        .catch(err => console.error('Erro ao carregar notícias:', err));
}

function postNews() {
    if(!currentUserPerms.manage_news) {
        alert('Você não tem permissão para publicar notícias!');
        return;
    }
    
    const title = document.getElementById('newsTitle').value;
    const img = document.getElementById('newsImg').value;
    const desc = document.getElementById('newsDesc').value;
    const fullContent = document.getElementById('newsFullContent').value;
    
    if(!title || !img || !desc) {
        alert('Preencha título, imagem e resumo!');
        return;
    }
    
    fetch('/api/news', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ title, img, desc, fullContent: fullContent || desc })
    })
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            alert('Notícia publicada!');
            
            document.getElementById('newsTitle').value = '';
            document.getElementById('newsImg').value = '';
            document.getElementById('newsDesc').value = '';
            document.getElementById('newsFullContent').value = '';
            
            loadNews();
        }
    })
    .catch(err => console.error('Erro ao publicar:', err));
}

function deleteNews(id) {
    if(!currentUserPerms.manage_news) {
        alert('Você não tem permissão para deletar notícias!');
        return;
    }
    
    if(!confirm('Tem certeza que deseja deletar esta notícia?')) return;
    
    fetch('/api/news/delete', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ id })
    })
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            alert('Notícia removida!');
            loadNews();
        }
    })
    .catch(err => console.error('Erro ao deletar:', err));
}

// Carrega visão geral ao iniciar
loadOverview();