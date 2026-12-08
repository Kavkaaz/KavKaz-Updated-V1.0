KAVKAZ MAFIA — Render Edition (überarbeitet)

ENTHALTEN
- Cinematisches dunkles Design mit weicheren Schriften, Glas-/Blur-Flächen und roten Lichtakzenten
- Flüssigere Seitenwechsel und Hover-Animationen
- Musikplayer mit 3 Tracks, Trackwechsel und automatischem nächsten Track
- Musik startet nach der ersten bewussten Nutzerinteraktion (Browser blockieren Autoplay mit Ton vor Interaktion)
- Einklappbarer Live-Chat mit animierten Nachrichten und einfacher Beleidigungszensur
- Discord-Login und serverseitig geschützter Adminbereich
- Admin kann Rollen per Discord-Benutzer-ID vergeben

WICHTIGE HINWEISE
- Chatnachrichten und Rollen werden in dieser Version im Arbeitsspeicher gehalten. Auf Render Free können sie bei Neustart/Schlafphase verloren gehen. Für dauerhaft gespeicherte Nachrichten/Rollen ist eine Datenbank (z.B. Render Postgres) nötig.
- Der Chat erfordert Discord-Login zum Schreiben; Lesen ist öffentlich.
- Die automatische Musikwiedergabe beginnt erst nach dem ersten Klick/Tastendruck, weil Browser Autoplay mit Ton blockieren.
- Beleidigungsfilter ist eine einfache Wortliste, kein vollständiger Moderations-/Sicherheitsfilter.

RENDER
Wenn das GitHub-Repository den Ordner KavKaz_Mafia_Website im Hauptverzeichnis enthält, muss in Render unter Settings > Build & Deploy > Root Directory exakt KavKaz_Mafia_Website stehen.
Wenn package.json und render.yaml direkt im Repository-Hauptverzeichnis liegen, Root Directory leer lassen.

Render Environment Variables:
DISCORD_CLIENT_ID
DISCORD_CLIENT_SECRET
DISCORD_REDIRECT_URI = https://DEINE-RENDER-DOMAIN/auth/discord/callback
SESSION_SECRET (Render kann diesen Wert generieren)
ADMIN_DISCORD_IDS = deine Discord-Benutzer-ID (bei mehreren IDs kommasepariert)

Discord Developer Portal > OAuth2 > Redirects muss exakt dieselbe DISCORD_REDIRECT_URI enthalten.

Start lokal: npm install && npm start
