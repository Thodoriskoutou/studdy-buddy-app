/** What every api handler gets: the verified caller and the request body. */
export type Ctx = { uid: string; data: Record<string, unknown> };

export type Handler = (ctx: Ctx) => Promise<unknown>;

export type Handlers = Record<string, Handler>;
