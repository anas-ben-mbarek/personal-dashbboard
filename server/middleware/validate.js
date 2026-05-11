function fail(res, message, status = 400) {
  return res.status(status).json({ success: false, error: message });
}

function requiredFields(fields) {
  return (req, res, next) => {
    const missing = fields.find((field) => {
      const value = req.body[field];
      return value === undefined || value === null || value === '';
    });
    if (missing) return fail(res, `${missing} is required`);
    return next();
  };
}

function positiveNumber(field) {
  return (req, res, next) => {
    const value = Number(req.body[field]);
    if (!Number.isFinite(value) || value <= 0) {
      return fail(res, `${field} must be a positive number`);
    }
    req.body[field] = value;
    return next();
  };
}

function oneOf(field, values) {
  return (req, res, next) => {
    if (!values.includes(req.body[field])) {
      return fail(res, `${field} must be one of: ${values.join(', ')}`);
    }
    return next();
  };
}

module.exports = { fail, oneOf, positiveNumber, requiredFields };
