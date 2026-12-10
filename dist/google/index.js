async function accessToken(credentials) {
    const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: credentials.clientId,
            client_secret: credentials.clientSecret,
            refresh_token: credentials.refreshToken,
            grant_type: "refresh_token",
        }),
    });
    const token = (await response.json().catch(() => ({})));
    return response.ok && token.access_token ? token.access_token : null;
}
/**
 * Devuelve un MeetingProvider que crea el evento con Google Meet y retorna
 * el enlace de la videollamada, o null si no hay credenciales o falla.
 */
export function createGoogleMeetProvider(credentials) {
    const calendarId = credentials.calendarId || "primary";
    return {
        async createMeeting(request) {
            if (!credentials.clientId || !credentials.clientSecret || !credentials.refreshToken) {
                return null;
            }
            try {
                const token = await accessToken(credentials);
                if (!token)
                    return null;
                const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?conferenceDataVersion=1`, {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        summary: request.title,
                        description: request.description,
                        start: { dateTime: request.start.toISOString(), timeZone: request.timeZone },
                        end: { dateTime: request.end.toISOString(), timeZone: request.timeZone },
                        conferenceData: {
                            createRequest: {
                                requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                                conferenceSolutionKey: { type: "hangoutsMeet" },
                            },
                        },
                    }),
                });
                const event = (await response.json().catch(() => ({})));
                if (!response.ok)
                    return null;
                return (event.hangoutLink ||
                    event.conferenceData?.entryPoints?.find((entry) => entry.uri)?.uri ||
                    null);
            }
            catch {
                return null;
            }
        },
    };
}
//# sourceMappingURL=index.js.map