const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
});

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    members: {
      type: [memberSchema],
      validate: {
        validator: (members) => members.length >= 2 && members.length <= 20,
        message: 'A group needs between 2 and 20 members',
      },
    },
  },
  { timestamps: true }
);

groupSchema.methods.hasMember = function hasMember(memberId) {
  return this.members.some((m) => m._id.equals(memberId));
};

module.exports = mongoose.model('Group', groupSchema);
