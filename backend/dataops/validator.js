const Joi = require('joi');
const { dataopsValidationErrorsTotal } = require('../utils/metrics');

const ALLOWED_CATEGORIES = [
    'Electronics',
    'Cards & IDs',
    'Bags & Wallets',
    'Books & Stationery',
    'Personal Accessories',
    'Keys',
    'Clothing',
    'Other',
];

const ALLOWED_ITEM_TYPES = ['LOST', 'FOUND'];
const ALLOWED_ITEM_STATUSES = ['OPEN', 'CLAIMED', 'RETURNED', 'CLOSED'];
const ALLOWED_CLAIM_ACTIONS = ['APPROVED', 'REJECTED'];

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

const itemCreateSchema = Joi.object({
    title: Joi.string().trim().min(2).max(100).required(),
    description: Joi.string().trim().allow('', null).max(2000).default(''),
    category: Joi.string()
        .trim()
        .valid(...ALLOWED_CATEGORIES)
        .required(),
    item_type: Joi.string()
        .valid(...ALLOWED_ITEM_TYPES)
        .required(),
    report_date: Joi.string().pattern(isoDatePattern).optional(),
    student_id: Joi.number().integer().positive().required(),
    location_id: Joi.number().integer().positive().required(),
});

const itemUpdateSchema = Joi.object({
    title: Joi.string().trim().min(2).max(100).optional(),
    description: Joi.string().trim().allow('', null).max(2000).optional(),
    category: Joi.string()
        .trim()
        .valid(...ALLOWED_CATEGORIES)
        .optional(),
    item_status: Joi.string()
        .valid(...ALLOWED_ITEM_STATUSES)
        .optional(),
    location_id: Joi.number().integer().positive().optional(),
}).min(1);

const claimCreateSchema = Joi.object({
    item_id: Joi.number().integer().positive().required(),
    student_id: Joi.number().integer().positive().required(),
    claim_description: Joi.string().trim().min(5).max(2000).required(),
    claim_date: Joi.string().pattern(isoDatePattern).optional(),
});

const claimReviewSchema = Joi.object({
    action: Joi.string()
        .valid(...ALLOWED_CLAIM_ACTIONS)
        .required(),
    admin_id: Joi.number().integer().positive().default(1),
});

const etlItemSchema = Joi.object({
    title: Joi.string().trim().min(3).max(100).required(),
    description: Joi.string().trim().allow('', null).max(2000).default(''),
    category: Joi.string()
        .trim()
        .valid(...ALLOWED_CATEGORIES)
        .required(),
    item_type: Joi.string()
        .valid(...ALLOWED_ITEM_TYPES)
        .required(),
    item_status: Joi.string()
        .valid(...ALLOWED_ITEM_STATUSES)
        .default('OPEN'),
    report_date: Joi.string().pattern(isoDatePattern).required(),
    student_id: Joi.number().integer().positive().optional(),
    student_email: Joi.string().email().optional(),
    location_id: Joi.number().integer().positive().optional(),
    location_name: Joi.string().trim().optional(),
})
    .or('student_id', 'student_email')
    .or('location_id', 'location_name');

function validatePayload(schema, payload, entity) {
    const { error, value } = schema.validate(payload, {
        abortEarly: false,
        stripUnknown: true,
        convert: true,
    });

    if (error) {
        const details = error.details.map((d) => {
            const rule = d.type || 'validation_error';
            dataopsValidationErrorsTotal.inc({ entity, rule });
            return d.message.replace(/"/g, "'");
        });
        return { valid: false, errors: details, value: null };
    }

    return { valid: true, errors: [], value };
}

module.exports = {
    ALLOWED_CATEGORIES,
    ALLOWED_ITEM_TYPES,
    ALLOWED_ITEM_STATUSES,
    ALLOWED_CLAIM_ACTIONS,
    validateItemCreate: (payload) => validatePayload(itemCreateSchema, payload, 'Item'),
    validateItemUpdate: (payload) => validatePayload(itemUpdateSchema, payload, 'Item'),
    validateClaimCreate: (payload) => validatePayload(claimCreateSchema, payload, 'Claim'),
    validateClaimReview: (payload) => validatePayload(claimReviewSchema, payload, 'ClaimReview'),
    validateEtlItem: (payload) => validatePayload(etlItemSchema, payload, 'ETLItem'),
};
