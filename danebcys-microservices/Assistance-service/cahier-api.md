# Assistance Service — Cahier d'API

**Port** : 3007  
**Base URL** : `/api/v1/assistance`

---

## Authentification

- Routes publiques : Chat (sans auth)
- Routes protégées : `Authorization: Bearer <token>`
- Routes admin : Token + rôle `admin`

---

## Chat Bot (sans auth)

### GET /chat/start

Démarrage du chatbot (style Telegram).

**Réponse** :
```json
{
  "message": "Bonjour ! Comment puis-je vous aider ?",
  "buttons": [
    { "id": "livraison", "label": "Livraison", "type": "category" },
    { "id": "not_listed", "label": "Mon problème n'est pas répertorié", "type": "not_listed" }
  ]
}
```

### POST /chat

Envoi d'une étape du flux conversationnel.

**Corps** :
```json
{
  "step": "category",
  "categoryId": "livraison"
}
```
ou
```json
{
  "step": "topic",
  "topicId": "livraison-suivi"
}
```
ou
```json
{
  "step": "satisfied",
  "satisfied": true
}
```
ou
```json
{
  "step": "not_listed"
}
```

**Réponse** :
```json
{
  "message": "...",
  "buttons": [{ "id": "...", "label": "...", "type": "..." }],
  "suggestion": "create_ticket"
}
```

---

## Tickets (auth requise)

### GET /tickets

Liste des tickets de l'utilisateur connecté.

**Query** : `page`, `limit`, `status` (open, in_progress, resolved, closed)

**Réponse** :
```json
{
  "tickets": [
    {
      "ticket_id": "TICKET-XXXXXX",
      "subject": "...",
      "status": "open",
      "priority": "medium",
      "created_at": "...",
      "messages": []
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 5, "pages": 1 }
}
```

### POST /tickets

Créer un ticket.

**Corps** :
```json
{
  "subject": "Sujet du ticket",
  "message": "Description du problème..."
}
```

**Réponse** : `201`
```json
{
  "ticket": {
    "ticket_id": "TICKET-XXXXXX",
    "subject": "...",
    "status": "open",
    "priority": "medium",
    "created_at": "..."
  }
}
```

### GET /tickets/:ticketId

Détail d'un ticket (propriétaire uniquement).

**Réponse** :
```json
{
  "ticket": {
    "ticket_id": "TICKET-XXXXXX",
    "subject": "...",
    "status": "open",
    "priority": "medium",
    "messages": [
      { "id": "...", "content": "...", "sender": "user", "created_at": "..." }
    ]
  }
}
```

---

## Admin (auth + rôle admin)

### GET /admin/tickets

Liste tous les tickets.

**Query** : `page`, `limit`, `status`, `userId`

**Réponse** : même structure que GET /tickets

### PUT /admin/tickets/:ticketId/status

Changer le statut d'un ticket.

**Corps** :
```json
{
  "status": "in_progress"
}
```
Valeurs : `open`, `in_progress`, `resolved`, `closed`

### GET /admin/logs

Liste des logs admin.

**Query** : `page`, `limit`, `service_name`, `user_id`

### POST /admin/logs

Créer une entrée de log (pour tests).

---

## Routes internes (X-Service-Key)

### POST /internal/logs

Créer un log (appelé par d'autres services).

**Corps** :
```json
{
  "user_id": "uuid",
  "action": "...",
  "details": "...",
  "ip": "...",
  "service_name": "..."
}
```

### GET /internal/logs/user/:userId

Logs d'un utilisateur.

**Query** : `page`, `limit`
