package dev.ethantam.floe

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.database.sqlite.SQLiteConstraintException
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.widget.*
import dev.ethantam.floe.core.*
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.util.Locale

class LauncherActivity : Activity() {
    companion object { const val EXTRA_PATH = "floe.path" }
    private val store by lazy { JournalStore(this) }
    private val tabs = listOf("Home", "Accounts", "Trades", "Money", "Insights")
    private var tab = "Home"
    private lateinit var body: LinearLayout
    private val currency = NumberFormat.getCurrencyInstance(Locale.US)
    private fun usd(n: Double) = currency.format(n)
    private fun dp(n: Int) = (resources.displayMetrics.density * n).toInt()
    private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    private fun label(s: String, size: Int) = TextView(this).apply {
        text = s
        textSize = size.toFloat()
        setTextColor(Color.rgb(25, 48, 66))
        setPadding(0, dp(6), 0, dp(6))
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        tab = state?.getString("tab") ?: destination(intent)
    }
    override fun onResume() { super.onResume(); render() }
    override fun onSaveInstanceState(state: Bundle) { state.putString("tab", tab); super.onSaveInstanceState(state) }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); tab = destination(intent); render() }
    private fun destination(intent: Intent) = when (intent.getStringExtra(EXTRA_PATH)) {
        "#accounts" -> "Accounts"
        "#money" -> "Money"
        else -> "Home"
    }
    override fun onDestroy() { store.close(); super.onDestroy() }

    private fun render() {
        val journal = store.read()
        val now = Instant.now()
        val today = Market.tradingToday(now)
        Snapshot.save(this, widgetSnapshot(journal, now).toString())
        val root = column().apply {
            setPadding(dp(16), dp(8), dp(16), dp(8))
            setBackgroundColor(Color.rgb(236, 244, 250))
            setOnApplyWindowInsetsListener { v, insets ->
                v.setPadding(dp(16), dp(8) + insets.systemWindowInsetTop, dp(16), dp(8) + insets.systemWindowInsetBottom)
                insets
            }
        }
        root.addView(label("Floe", 18))
        root.addView(label(tab, 32))
        body = column()
        val scroll = ScrollView(this).apply { addView(body) }
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        val nav = LinearLayout(this)
        for (name in tabs) {
            nav.addView(TextView(this).apply {
                text = name
                gravity = android.view.Gravity.CENTER
                minHeight = dp(48)
                isSelected = name == tab
                setTextColor(if (isSelected) Color.rgb(0, 91, 137) else Color.DKGRAY)
                setOnClickListener { tab = name; render() }
            }, LinearLayout.LayoutParams(0, -2, 1f))
        }
        root.addView(nav)
        setContentView(root)
        when (tab) {
            "Home" -> {
                val daily = journal.trades.filter { it.date == today }
                card("Today's net P&L", usd(daily.sumOf { it.netPnl }), "$today · ${daily.size} trades")
                card("Journal", "${journal.accounts.size} accounts", "Saved on this device")
                action(if (journal.accounts.isEmpty()) "Add account" else "Log trade") {
                    if (journal.accounts.isEmpty()) accountForm() else entryForm(journal, false)
                }
                action("Privacy policy") {
                    AlertDialog.Builder(this).setTitle("Floe privacy policy")
                        .setMessage("Etos Studios stores accounts, trades, payouts and expenses in this app on your device. Home screen widgets use a local summary. The Android app does not send your journal to Etos Studios or third parties. Clearing app storage removes local records. For privacy questions, contact contact@floejournal.com.")
                        .setPositiveButton("Close", null).show()
                }
            }
            "Accounts" -> {
                action("Add account") { accountForm() }
                for (a in journal.accounts) {
                    val m = accountMetrics(a, journal.trades, journal.txns, today)
                    card(a.label, usd(m.balance), "${a.status} · ${m.trades} trades")
                }
            }
            "Trades", "Money" -> {
                val cash = tab == "Money"
                if (journal.accounts.isEmpty()) action("Add your first account") { accountForm() }
                else action(if (cash) "Record payout or expense" else "Log trade") { entryForm(journal, cash) }
                if (cash) {
                    for (t in journal.txns) card(t.type, usd(t.amount), "${t.date} · ${journal.accounts.first { it.id == t.accountId }.label}")
                } else for (t in journal.trades) card(t.account, usd(t.netPnl), t.date)
            }
            "Insights" -> {
                val wins = journal.trades.count { it.netPnl > 0 }
                card("Net trade P&L", usd(journal.trades.sumOf { it.netPnl }), "${journal.trades.size} recorded trades")
                card("Winning trades", "$wins", "Across all accounts")
                for ((day, trades) in journal.trades.groupBy { it.date }) card(day, usd(trades.sumOf { it.netPnl }), "${trades.size} trades")
            }
        }
    }

    private fun card(title: String, value: String, detail: String) {
        val panel = column().apply {
            setPadding(dp(16), dp(8), dp(16), dp(8))
            setBackgroundColor(Color.WHITE)
            addView(label(title, 16)); addView(label(value, 25)); addView(label(detail, 14))
        }
        body.addView(panel, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
    }
    private fun action(title: String, click: () -> Unit) {
        body.addView(Button(this).apply { text = title; setOnClickListener { click() } })
    }
    private fun field(form: LinearLayout, title: String, initial: String = "", numeric: Boolean = false): EditText {
        form.addView(label(title, 14))
        return EditText(this).apply {
            if (numeric) inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL or InputType.TYPE_NUMBER_FLAG_SIGNED
            setSingleLine(); setText(initial); form.addView(this)
        }
    }
    private fun choices(form: LinearLayout, title: String, options: List<String>): Spinner {
        form.addView(label(title, 14))
        return Spinner(this).apply {
            adapter = ArrayAdapter(this@LauncherActivity, android.R.layout.simple_spinner_dropdown_item, options)
            form.addView(this)
        }
    }
    private fun dialog(title: String, form: LinearLayout, save: () -> String?) {
        form.setPadding(dp(18), 0, dp(18), dp(8))
        val error = label("", 14).apply { visibility = View.GONE }
        form.addView(error)
        val box = AlertDialog.Builder(this).setTitle(title).setView(ScrollView(this).apply { addView(form) })
            .setNegativeButton("Cancel", null).setPositiveButton("Save", null).create()
        box.show()
        box.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val message = save()
            if (message == null) { box.dismiss(); render() }
            else { error.text = message; error.visibility = View.VISIBLE }
        }
    }
    private fun accountForm() {
        val form = column()
        val name = field(form, "Account name")
        val balance = field(form, "Starting balance (USD)", numeric = true)
        val phase = choices(form, "Stage", listOf("eval", "funded", "live"))
        val limits = listOf("Profit target", "End-of-day trailing drawdown", "Daily loss limit", "Minimum payout").map {
            field(form, "$it (USD, optional)", numeric = true)
        }
        dialog("Add account", form) {
            val optional = limits.map { it.text.toString().trim() }
            val amounts = optional.map { it.toDoubleOrNull() }
            val amount = balance.text.toString().toDoubleOrNull()
            when {
                name.text.isBlank() -> "Enter an account name."
                amount == null || !amount.isFinite() || amount < 0 -> "Enter a valid starting balance."
                optional.indices.any { optional[it].isNotEmpty() && amounts[it]?.let { n -> n.isFinite() && n > 0 } != true } -> "Rule amounts must be positive numbers."
                else -> try {
                    val rules = Rules(start = amount, target = amounts[0], dd = amounts[1], dll = amounts[2], minPayout = amounts[3])
                    store.addAccount(name.text.toString().trim(), amount, phase.selectedItem.toString(), rules); null
                } catch (e: SQLiteConstraintException) { "An account already has that name." }
            }
        }
    }
    private fun entryForm(j: Journal, cash: Boolean) {
        val form = column()
        val account = choices(form, "Account", j.accounts.map { it.label })
        val type = if (cash) choices(form, "Type", listOf("Payout", "Expense")) else null
        val date = field(form, "Trading day (YYYY-MM-DD)", Market.tradingToday(Instant.now()))
        val value = field(form, if (cash) "Amount (USD)" else "Net P&L (USD)", numeric = true)
        dialog(if (cash) "Record transaction" else "Log trade", form) {
            val amount = value.text.toString().toDoubleOrNull()
            val day = runCatching { LocalDate.parse(date.text.toString()) }.getOrNull()
            when {
                day == null -> "Enter a date as YYYY-MM-DD."
                amount == null || !amount.isFinite() || (cash && amount <= 0) -> "Enter a valid amount."
                else -> {
                    store.addEntry(j.accounts[account.selectedItemPosition].id, day.toString(), type?.selectedItem?.toString() ?: "Trade", amount)
                    null
                }
            }
        }
    }
}
