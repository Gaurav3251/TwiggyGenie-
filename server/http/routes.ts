import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { AREAS } from "../../shared/areas.js";
import type { ChatEvent } from "../../shared/types.js";
import { chat } from "../agent/genie.js";
import { AppError } from "../errors.js";
import * as auth from "../services/auth.js";
import { addToCart, viewCart } from "../services/cart.js";
import { menu, search, searchSchema } from "../services/catalog.js";
import { cancelOrder, listOrders, placeOrder, previewOrder, trackOrder } from "../services/orders.js";
import { countMessage } from "../services/usage.js";

export const api = Router();

const bearer = (req: Request) => req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1] ?? "";

async function currentUser(req: Request) {
  const user = await auth.userForToken(bearer(req));
  if (!user) throw new AppError("unauthorized", "Please log in", 401);
  return user;
}

const signupSchema = auth.credentialsSchema.extend({ profile: auth.profileSchema });

api.get("/health", (_req, res) => void res.json({ ok: true }));
api.get("/areas", (_req, res) => void res.json(AREAS));

api.post("/auth/signup", async (req, res) => {
  const body = signupSchema.parse(req.body);
  const user = await auth.createUser(body.email, body.password, body.profile);
  res.status(201).json({ token: await auth.issueToken(user.id), user });
});

api.post("/auth/login", async (req, res) => {
  const body = auth.credentialsSchema.parse(req.body);
  res.json(await auth.login(body.email, body.password));
});

/** Required by the hackathon tests. */
api.post("/eval/token", async (req, res) => {
  res.json({ token: await auth.createEvalUser(auth.profileSchema.parse(req.body)) });
});

api.get("/me", async (req, res) => void res.json(await currentUser(req)));
api.put("/me", async (req, res) => {
  const user = await currentUser(req);
  res.json(await auth.updateProfile(user.id, auth.profileSchema.parse(req.body)));
});

/** Query strings arrive as text. */
const querySchema = searchSchema.omit({ exclude_allergens: true }).extend({
  veg_only: z.stringbool().optional(),
  min_spice: z.coerce.number().optional(),
  max_price: z.coerce.number().optional(),
  min_rating: z.coerce.number().optional(),
  max_eta_minutes: z.coerce.number().optional(),
});

api.get("/restaurants", async (req, res) => {
  const user = await currentUser(req);
  res.json(await search(user, querySchema.parse(req.query)));
});
api.get("/restaurants/:id/menu", async (req, res) => {
  res.json(await menu(await currentUser(req), req.params.id));
});

api.get("/cart", async (req, res) => void res.json(await viewCart(await currentUser(req))));
api.post("/cart/items", async (req, res) => {
  const user = await currentUser(req);
  const body = z
    .object({
      dishId: z.string(),
      quantity: z.number().int().min(0).max(50),
      mode: z.enum(["add", "set"]).default("add"),
      replaceCart: z.boolean().optional(),
    })
    .parse(req.body);
  res.json(await addToCart(user, body));
});

api.post("/orders/preview", async (req, res) => void res.json(await previewOrder(await currentUser(req))));
api.post("/orders", async (req, res) => {
  const user = await currentUser(req);
  const body = z.object({ confirmationId: z.string(), confirmLargeOrder: z.boolean().optional() }).parse(req.body);
  res.status(201).json(await placeOrder(user, body.confirmationId, body.confirmLargeOrder));
});
api.get("/orders", async (req, res) => void res.json(await listOrders(await currentUser(req))));
api.get("/orders/:id", async (req, res) => void res.json(await trackOrder(await currentUser(req), req.params.id)));
api.post("/orders/:id/cancel", async (req, res) => {
  res.json(await cancelOrder(await currentUser(req), req.params.id));
});

function openStream(res: Response) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" });
  return (data: unknown) => void res.write(`data: ${JSON.stringify(data)}\n\n`);
}

/** Pushes status changes. It ends on a final status, or after 4 minutes so the client reconnects. */
api.get("/orders/:id/stream", async (req, res) => {
  const user = await currentUser(req);
  let order = await trackOrder(user, req.params.id);
  const send = openStream(res);
  let open = true;
  res.on("close", () => (open = false));
  const stopAt = Date.now() + 240_000;
  let last = "";
  while (open) {
    if (order.status !== last) send({ ...order, status: (last = order.status) });
    if (order.status === "DELIVERED" || order.status === "CANCELLED" || Date.now() > stopAt) break;
    await new Promise((r) => setTimeout(r, 3000));
    order = await trackOrder(user, req.params.id);
  }
  res.end();
});

api.post("/chat", async (req, res) => {
  const user = await currentUser(req);
  const body = z.object({ message: z.string().trim().min(1).max(500), threadId: z.uuid() }).parse(req.body);
  await countMessage(user.id);

  const send = openStream(res);
  const emit = (event: ChatEvent) => send(event);
  try {
    await chat({ token: bearer(req), userId: user.id, profile: user, threadId: body.threadId, message: body.message, emit });
  } catch (err) {
    console.error(err);
    emit({ type: "error", message: err instanceof AppError ? err.message : "Something went wrong. Please try again." });
  }
  emit({ type: "done" });
  res.end();
});
