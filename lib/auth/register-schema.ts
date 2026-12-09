import { z } from "zod";
import * as field from "@/lib/validation/fields";

/**
 * What POST /api/register accepts. Lives in its own module so the form's real
 * payload can be checked without a database (npm run test:register).
 */
export const registerSchema = z.object({
  name: field.personName,
  email: field.email,
  // Length only: a password is the one field whose contents are nobody's
  // business, and rules about its shape make it weaker, not stronger.
  password: z.string().min(8, "Use at least 8 characters").max(200),
  // Direct signups send null. Referral signups still require verification in
  // the route. A plain z.string() here is what showed customers the raw
  // message "Expected string, received null" and blocked every direct signup.
  turnstileToken: z.string().max(2048).nullish(),
  // The form sends an empty string when there is no referral.
  refCode: z.preprocess(
    (value) => typeof value === "string" && field.cleanText(value) === "" ? undefined : value,
    field.code.optional()
  ),
});
