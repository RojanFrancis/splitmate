// Validates req.body against a zod schema and replaces it with the parsed value.
function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request body is invalid',
          details: result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
        },
      });
    }
    req.body = result.data;
    next();
  };
}

module.exports = { validateBody };
