import { Tags, Users } from "lucide-react";
import { useState } from "react";
import type { Category, User } from "../api";
import AdminCategories from "./AdminCategories";
import AdminUsers from "./AdminUsers";
import type { ShowToast } from "./Toast";

interface Props {
  user: User;
  categories: Category[];
  onCategoriesChanged: () => void;
  toast: ShowToast;
}

export default function Admin({ user, categories, onCategoriesChanged, toast }: Props) {
  const [section, setSection] = useState<"categories" | "users">("categories");
  return (
    <section className="page">
      <div className="page-head">
        <h1>Admin</h1>
        <div className="segmented admin-switch" role="tablist">
          <button type="button" className={section === "categories" ? "active" : ""} onClick={() => setSection("categories")}>
            <Tags size={16} /> Categories
          </button>
          <button type="button" className={section === "users" ? "active" : ""} onClick={() => setSection("users")}>
            <Users size={16} /> Accounts
          </button>
        </div>
      </div>
      {section === "categories" ? (
        <AdminCategories categories={categories} onChanged={onCategoriesChanged} toast={toast} />
      ) : (
        <AdminUsers me={user} toast={toast} />
      )}
    </section>
  );
}
