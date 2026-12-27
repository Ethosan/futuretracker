package dev.ethantam.floe

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import dev.ethantam.floe.core.*
import java.util.UUID

class JournalStore(context: Context) : SQLiteOpenHelper(context, "journal.db", null, 1) {
    override fun onConfigure(db: SQLiteDatabase) = db.setForeignKeyConstraintsEnabled(true)

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE accounts (id TEXT PRIMARY KEY, label TEXT NOT NULL UNIQUE COLLATE NOCASE, balance REAL NOT NULL, phase TEXT NOT NULL, target REAL, drawdown REAL, dailyLimit REAL, payout REAL)")
        db.execSQL("CREATE TABLE entries (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), day TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL)")
    }

    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) = error("Unknown journal version")

    fun addAccount(name: String, balance: Double, phase: String, rules: Rules) {
        writableDatabase.insertOrThrow("accounts", null, ContentValues().apply {
            put("id", UUID.randomUUID().toString())
            put("label", name)
            put("balance", balance)
            put("phase", phase)
            put("target", rules.target)
            put("drawdown", rules.dd)
            put("dailyLimit", rules.dll)
            put("payout", rules.minPayout)
        })
    }

    fun addEntry(account: String, day: String, kind: String, amount: Double) {
        writableDatabase.insertOrThrow("entries", null, ContentValues().apply {
            put("id", UUID.randomUUID().toString())
            put("account", account)
            put("day", day)
            put("kind", kind)
            put("amount", amount)
        })
    }

    fun read(): Journal {
        val accounts = mutableListOf<Account>()
        readableDatabase.rawQuery("SELECT id,label,balance,phase,target,drawdown,dailyLimit,payout FROM accounts ORDER BY label COLLATE NOCASE", null).use { c ->
            while (c.moveToNext()) {
                val size = c.getDouble(2)
                fun optional(index: Int) = if (c.isNull(index)) null else c.getDouble(index)
                val rules = Rules(start = size, target = optional(4), dd = optional(5), dll = optional(6), minPayout = optional(7))
                accounts += Account(id = c.getString(0), label = c.getString(1), nickname = c.getString(1),
                    size = size, status = c.getString(3), rules = AccountRules(rules, rules))
            }
        }
        val trades = mutableListOf<Trade>()
        val money = mutableListOf<Txn>()
        readableDatabase.rawQuery("SELECT e.id,a.id,a.label,e.day,e.kind,e.amount FROM entries e JOIN accounts a ON a.id=e.account ORDER BY e.day DESC,e.rowid DESC", null).use { c ->
            while (c.moveToNext()) {
                if (c.getString(4) == "Trade") {
                    trades += Trade(c.getString(0), c.getString(2), c.getString(3), c.getDouble(5))
                } else {
                    money += Txn(c.getString(0), c.getString(1), c.getString(4), c.getDouble(5), c.getString(3))
                }
            }
        }
        return Journal(accounts, trades, txns = money)
    }
}
