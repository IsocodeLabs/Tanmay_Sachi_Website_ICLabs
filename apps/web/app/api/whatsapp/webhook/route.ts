import { publicDb } from "@/lib/supabase/public";
import { answerChallenge, receiveNotification } from "@/lib/whatsapp";

export const GET = (request: Request) => answerChallenge(request);
export const POST = (request: Request) => receiveNotification(publicDb(), request);
