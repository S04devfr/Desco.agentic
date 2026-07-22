const { z } = require("zod");
const { generateDesignBrief } = require("./dizayner.service");

const RequestSchema = z.object({
  requestText: z.string().min(3),
  brand: z.enum(["desco_premium", "the_choy"]),
  context: z.string().optional(),
});

/** POST /agents/dizayner/generate — Mirabbos yoki boshqa agent shu orqali so'rov beradi */
async function generateController(req, res) {
  const parsed = RequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  try {
    const result = await generateDesignBrief(parsed.data);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

module.exports = { generateController };
