import mongoose, { Schema } from "mongoose";
import { defaultAuthorColor, authorColorPattern } from "../../utils/author-schema.js";
export { AuthorZodSchema } from "../../utils/author-schema.js";

import Article from "./article.js";

const authorSchema = new Schema({
    lastname: {
        type: String,
    },
    firstname: {
        type: String,
    },
    email: {
        type: String,
    },
    image: {
        type: String,
    },
    bio: {
        type: String,
    },
    color: {
        type: String,
        default: defaultAuthorColor,
        trim: true,
        match: authorColorPattern,
    },
    list_articles: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Article",
        },
    ],
});

authorSchema.pre(
    "findOneAndDelete",
    { document: true, query: true },
    async function (next) {
        try {
            // Unset all articles' author
            await Article.updateMany(
                { author: this.getQuery()._id },
                { author: null }
            );
        } catch (error) {
            return next(error);
        }

        next();
    }
);

authorSchema.pre("findOneAndUpdate", function (next) {
    this.options.runValidators = true;
    next();
});

export default mongoose.model("Author", authorSchema);
