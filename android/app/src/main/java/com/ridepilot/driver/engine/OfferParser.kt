package com.ridepilot.driver.engine

import java.util.Locale
import java.util.UUID

/**
 * Turns the visible text of a driver-app notification or screen into a normalised [Offer].
 *
 * Design rules (see docs/DETECTION.md):
 *  - Be conservative. A field we cannot prove is returned as null, never guessed. Missing data makes
 *    the rules engine answer REVIEW instead of a confident wrong ACCEPTABLE.
 *  - Reject everything that is not a *new, unaccepted* ride request: earnings pages, wallet, trips in
 *    progress, completed-trip summaries, promos, "you are online" banners, T&C "Accept" buttons.
 *  - Screens that show an offer on top of a dashboard contain dashboard amounts too ("Today ₹1,240"),
 *    so every amount is judged by the text around it, not by its position alone.
 */
object OfferParser {
    private const val MAX_CHARS = 6000

    /* ---------------------------- normalisation ---------------------------- */

    private val SEPARATORS = Regex("\\s[•·|]\\s|\\s[–—]\\s|\\u2022|\\u00B7")
    private val CURRENCY_PREFIX = Regex("(?i)(?<![a-z])(?:rs\\.?|inr)\\s*(?=\\d)")
    private val CURRENCY_SUFFIX = Regex("(?i)(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:rs\\.?|inr|rupees?)(?![a-z])")
    private val RUPEE_SPACE = Regex("₹\\s+(?=\\d)")
    private val DIGIT_COMMA = Regex("(?<=\\d),(?=\\d)")

    /** Splits raw fragments into clean, ASCII-digit, ₹-normalised lines. */
    fun lines(fragments: List<String>): List<String> {
        val out = ArrayList<String>()
        var budget = MAX_CHARS
        for (f in fragments) {
            if (budget <= 0) break
            val clipped = if (f.length > budget) f.substring(0, budget) else f
            budget -= clipped.length
            for (part in clipped.split('\n', '\r')) {
                for (seg in part.split(SEPARATORS)) {
                    val n = normalizeLine(seg)
                    if (n.isNotEmpty()) out.add(n)
                }
            }
        }
        return out
    }

    fun normalizeLine(s: String): String {
        val sb = StringBuilder(s.length)
        for (ch in s) {
            when {
                ch == '\u00A0' || ch == '\u2007' || ch == '\u202F' || ch == '\t' -> sb.append(' ')
                ch in '\u200B'..'\u200F' || ch == '\uFEFF' -> Unit
                ch.code > 127 && Character.isDigit(ch) -> sb.append(Character.digit(ch, 10))
                else -> sb.append(ch)
            }
        }
        var t = sb.toString()
        t = CURRENCY_SUFFIX.replace(t) { "₹${it.groupValues[1]}" }
        t = CURRENCY_PREFIX.replace(t, "₹")
        t = RUPEE_SPACE.replace(t, "₹")
        t = DIGIT_COMMA.replace(t, "")
        return t.replace(Regex("\\s+"), " ").trim()
    }

    /* ---------------------------- classification ---------------------------- */

    private val WITHDRAWN = Regex(
        "(?i)\\b(ride|trip|request|booking|order)\\s+(has\\s+been\\s+|was\\s+|is\\s+)?(cancel+ed|expired|withdrawn|unavailable|reassigned|taken|missed)\\b|" +
            "\\b(customer|rider|passenger|user)\\s+(has\\s+)?cancel+ed\\b|\\bno longer available\\b|\\brequest (timed out|expired)\\b|" +
            "\\b(you )?missed (a |the )?(ride|trip|request)( request)?\\b|\\byou missed\\b",
    )
    private val IN_PROGRESS = Regex(
        "(?i)\\b(start (the )?(ride|trip)|enter (the )?otp|verify otp|reached (the )?pickup|arrived at pickup|i('| ha)ve arrived|i'm here|" +
            "end (the )?(ride|trip)|complete (the )?(ride|trip)|(ride|trip) (completed|ended|summary)|collect (cash|payment|₹)|" +
            "payment (received|collected|mode|summary)|navigate to|going to (the )?pickup|on (the )?trip|slide to (start|end))\\b",
    )
    private val DASHBOARD = Regex(
        "(?i)\\b(total earnings?|today'?s earnings?|todays earnings?|weekly earnings?|monthly earnings?|earnings? summary|my earnings?|" +
            "earnings? history|wallet|payouts?|settlements?|passbook|leaderboard|weekly goal|daily goal|you('ve| have)? earned|" +
            "go online|you('re| are) online|you('re| are) offline|looking for (rides|trips|requests)|finding (rides|trips|requests)|" +
            "no (rides|trips|requests)|rated you|rate (the )?(rider|customer)|referral)\\b",
    )
    private val REQUEST_PHRASE = Regex(
        "(?i)\\b(new|incoming)\\s+(ride|trip|booking|request|order|delivery|parcel)\\b|" +
            "\\b(ride|trip|booking|pickup|delivery|parcel)\\s+request\\b|\\brequest(ing)?\\s+(a\\s+)?(ride|trip)\\b",
    )
    private val ACCEPT_LINE = Regex(
        "(?i)^(swipe to |slide to |tap to |press to )?(accept( (ride|trip|request|booking|order|now))?|confirm (ride|trip|request))( & go| and go)?[!.]?$",
    )
    private val DECLINE_LINE = Regex("(?i)^(decline|reject|ignore|skip|dismiss|not now|pass)( (ride|trip|request))?[!.]?$")
    private val PICKUP_WORD = Regex("(?i)\\b(pick\\s?-?up|from you|away)\\b")
    private val DROP_WORD = Regex("(?i)\\b(drop(\\s?-?off)?|destination|dest\\.?)\\b")

    fun classify(
        platform: Platform,
        source: Source,
        fragments: List<String>,
        now: Long,
        id: String = UUID.randomUUID().toString(),
        keepRaw: Boolean = false,
    ): Classification {
        val lines = lines(fragments)
        if (lines.isEmpty()) return Classification.NotOffer("empty")
        val text = lines.joinToString("\n")

        if (WITHDRAWN.containsMatchIn(text) && !REQUEST_PHRASE.containsMatchIn(text.replace(WITHDRAWN, ""))) {
            return Classification.Withdrawn("withdrawn")
        }

        val hasAccept = lines.any { ACCEPT_LINE.matches(it) }
        val hasDecline = lines.any { DECLINE_LINE.matches(it) }
        val requestPhrase = REQUEST_PHRASE.containsMatchIn(text)
        val explicit = requestPhrase || (hasAccept && hasDecline)

        if (!explicit && !hasAccept) {
            if (IN_PROGRESS.containsMatchIn(text)) return Classification.NotOffer("trip in progress")
            if (DASHBOARD.containsMatchIn(text)) return Classification.NotOffer("dashboard / earnings")
        }
        if (IN_PROGRESS.containsMatchIn(text) && !explicit) {
            return Classification.NotOffer("trip in progress")
        }

        val fare = extractFare(lines)
        val measures = extractMeasures(lines)
        val pickupKm = measures.firstDistance(Role.PICKUP)
        val tripKm = measures.firstDistance(Role.TRIP)
        val pickupEta = measures.firstTime(Role.PICKUP)
        val tripMin = measures.firstTime(Role.TRIP)
        val (pickupLoc, dropLoc) = extractLocations(lines)

        val hasRoleWords = PICKUP_WORD.containsMatchIn(text) || DROP_WORD.containsMatchIn(text)
        val anyDistance = measures.any { it.kind == Kind.DISTANCE }

        val accepted = when {
            requestPhrase -> true
            hasAccept && fare != null && (anyDistance || hasRoleWords) -> true
            fare != null && hasRoleWords && anyDistance -> true
            else -> false
        }
        if (!accepted) {
            return Classification.NotOffer(if (fare == null) "no fare" else "not a ride request")
        }

        val rideType = extractRideType(text)
        var score = 0.0
        if (fare != null) score += 0.4
        if (pickupKm != null) score += 0.15
        if (tripKm != null) score += 0.2
        if (pickupEta != null || tripMin != null) score += 0.1
        if (pickupLoc != null || dropLoc != null) score += 0.1
        if (rideType != null) score += 0.05

        return Classification.IsOffer(
            Offer(
                id = id,
                platform = platform,
                receivedAt = now,
                source = source,
                fare = fare,
                pickupLocation = pickupLoc,
                destination = dropLoc,
                pickupDistanceKm = pickupKm,
                pickupEtaMin = pickupEta,
                tripDistanceKm = tripKm,
                tripDurationMin = tripMin,
                rideType = rideType,
                confidence = Math.round(score * 100) / 100.0,
                rawText = if (keepRaw) text else null,
            ),
        )
    }

    /* ---------------------------- fare ---------------------------- */

    private val AMOUNT = Regex("₹(\\d+(?:\\.\\d{1,2})?)")
    private val RANGE_JOIN = Regex("^\\s*(?:-|–|—|to)\\s*$", RegexOption.IGNORE_CASE)
    private val RATE_SUFFIX = Regex("(?i)^\\s*(/|per\\s)\\s*(km|kilomet|hr|hour|min|mile)")
    private val HARD_EXCLUDE = Regex(
        "(?i)(today|wallet|balance|goal|target|weekly|monthly|bonus|incentive|surge|(?<!\\bbike )(?<!\\bauto )(?<!\\bcab )(?<!\\bcar )boost|toll|\\btips?\\b|cashback|coins?|reward|" +
            "referral|minimum|cancell?ation|penalty|\\bfine\\b|\\bdue\\b|credit|discount|coupon|saved|insurance|subscription|" +
            "\\bplan\\b|\\bpass\\b|per km|/km|rate card|waiting charge|night charge|parking)",
    )
    private val SOFT_EXCLUDE = Regex("(?i)(earnings?|earned|\\btotal\\b)")
    private val POSITIVE = Regex("(?i)(fare|estimated|\\best\\b|trip|ride|you('ll)? earn|will earn|payout|offer|price|amount|\\bearn\\b)")

    private data class Candidate(val value: Double, val score: Int, val order: Int)

    fun extractFare(lines: List<String>): Double? {
        val cands = ArrayList<Candidate>()
        var order = 0
        for ((li, line) in lines.withIndex()) {
            val ms = AMOUNT.findAll(line).toList()
            var i = 0
            while (i < ms.size) {
                val m = ms[i]
                var value = m.groupValues[1].toDouble()
                val prevEnd = if (i == 0) 0 else ms[i - 1].range.last + 1
                val nextStart = if (i + 1 < ms.size) ms[i + 1].range.first else line.length
                val before = line.substring(prevEnd, m.range.first)
                val after = line.substring(m.range.last + 1, nextStart)
                // "₹120 - ₹140": be conservative and use the lower bound.
                if (i + 1 < ms.size && RANGE_JOIN.matches(after)) {
                    value = minOf(value, ms[i + 1].groupValues[1].toDouble())
                    i++
                }
                var segment = "$before ${m.value} $after"
                // A bare amount ("₹1240") is judged by the short label line next to it ("Today's earnings").
                if (before.isBlank() && after.isBlank()) {
                    lines.getOrNull(li - 1)?.takeIf { it.length <= 32 && !AMOUNT.containsMatchIn(it) }?.let { segment += " $it" }
                    lines.getOrNull(li + 1)?.takeIf { it.length <= 32 && !AMOUNT.containsMatchIn(it) }?.let { segment += " $it" }
                }
                i++
                if (RATE_SUFFIX.containsMatchIn(after)) continue
                if (HARD_EXCLUDE.containsMatchIn(segment)) continue
                val positive = POSITIVE.containsMatchIn(segment)
                // A bare amount on its own line is typical for the big fare number on an offer card.
                if (!positive && SOFT_EXCLUDE.containsMatchIn(segment)) continue
                if (value < 5 || value > 50000) continue
                cands.add(Candidate(value, if (positive) 3 else 1, order++))
            }
        }
        return cands.maxWithOrNull(compareBy<Candidate>({ it.score }, { -it.order }))?.value
    }

    /* ---------------------------- distances & times ---------------------------- */

    enum class Kind { DISTANCE, TIME }
    enum class Role { PICKUP, TRIP, UNKNOWN }

    data class Measure(val kind: Kind, val value: Double, val line: Int, val start: Int, val end: Int, var role: Role = Role.UNKNOWN)

    private val DIST = Regex(
        "(?i)(\\d+(?:\\.\\d+)?)\\s*(km|kms|kilomet(?:er|re)s?|meters?|metres?|mtrs?|mi|miles?|m)(?![a-z])",
    )
    private val HOURS = Regex("(?i)(\\d+(?:\\.\\d+)?)\\s*(?:hrs?|hours?)(?![a-z])(?:\\s*(\\d+)\\s*(?:mins?|minutes?)(?![a-z]))?")
    private val MINS = Regex("(?i)(\\d+(?:\\.\\d+)?)\\s*(?:mins?|minutes?)(?![a-z])")
    private val PICKUP_KEY = Regex("(?i)(pick\\s?-?up|\\baway\\b|from you|\\beta\\b|\\barriv|to reach|\\breach\\b|\\bcustomer\\b|\\bnear(by)?\\b)")
    private val TRIP_KEY = Regex("(?i)(\\btrip\\b|\\bride\\b|\\bdrop|destination|\\bdest\\b|total (distance|time)|journey|travel|duration|\\bdistance\\b)")
    private val FILLER = Regex("^[\\s()\\[\\],.:;/\\-–]*$")

    private fun kmOf(value: Double, unit: String): Double {
        val u = unit.lowercase(Locale.ROOT)
        return when {
            u.startsWith("k") -> value
            u == "m" || u.startsWith("met") || u.startsWith("mtr") -> value / 1000.0
            else -> value * 1.609344 // mi / mile(s)
        }
    }

    fun extractMeasures(lines: List<String>): List<Measure> {
        val found = ArrayList<Measure>()
        lines.forEachIndexed { li, line ->
            val taken = BooleanArray(line.length)
            fun mark(r: IntRange) { for (k in r) if (k in taken.indices) taken[k] = true }
            fun free(r: IntRange) = r.none { it in taken.indices && taken[it] }
            HOURS.findAll(line).forEach { m ->
                val h = m.groupValues[1].toDouble()
                val mm = m.groupValues[2].takeIf { it.isNotEmpty() }?.toDouble() ?: 0.0
                found.add(Measure(Kind.TIME, h * 60 + mm, li, m.range.first, m.range.last + 1))
                mark(m.range)
            }
            MINS.findAll(line).forEach { m ->
                if (free(m.range)) {
                    found.add(Measure(Kind.TIME, m.groupValues[1].toDouble(), li, m.range.first, m.range.last + 1))
                    mark(m.range)
                }
            }
            DIST.findAll(line).forEach { m ->
                if (free(m.range)) {
                    val km = kmOf(m.groupValues[1].toDouble(), m.groupValues[2])
                    if (km in 0.0..500.0) {
                        found.add(Measure(Kind.DISTANCE, km, li, m.range.first, m.range.last + 1))
                        mark(m.range)
                    }
                }
            }
        }
        found.sortWith(compareBy({ it.line }, { it.start }))
        assignRoles(lines, found)
        return found
    }

    /** Groups adjacent measures ("7 min (2.1 km) away") and decides pickup vs trip from nearby words. */
    private fun assignRoles(lines: List<String>, ms: List<Measure>) {
        var i = 0
        while (i < ms.size) {
            var j = i
            while (j + 1 < ms.size && ms[j + 1].line == ms[i].line &&
                FILLER.matches(lines[ms[i].line].substring(ms[j].end, ms[j + 1].start))
            ) j++
            val line = lines[ms[i].line]
            val before = line.substring(if (i > 0 && ms[i - 1].line == ms[i].line) ms[i - 1].end else 0, ms[i].start)
            val afterEnd = if (j + 1 < ms.size && ms[j + 1].line == ms[i].line) ms[j + 1].start else line.length
            val after = line.substring(ms[j].end, afterEnd).take(20)

            fun roleOf(s: String): Role? {
                val p = PICKUP_KEY.findAll(s).lastOrNull()
                val t = TRIP_KEY.findAll(s).lastOrNull()
                return when {
                    p != null && t != null -> if (p.range.first > t.range.first) Role.PICKUP else Role.TRIP
                    p != null -> Role.PICKUP
                    t != null -> Role.TRIP
                    else -> null
                }
            }

            var role = roleOf(before) ?: roleOf(after)
            if (role == null && ms[i].start <= 1) {
                // Value on its own line: the label is one or two lines up ("Pickup" / address / "1.2 km").
                for (k in 1..2) {
                    val idx = ms[i].line - k
                    if (idx < 0 || ms.any { it.line == idx }) break
                    val cand = lines[idx]
                    // A different field (amount) ends the search; a title like "New ride request" is not a label.
                    if (cand.contains('₹')) break
                    if (REQUEST_PHRASE.containsMatchIn(cand)) continue
                    role = roleOf(cand)
                    if (role != null) break
                }
            }
            if (role == null && ms[i].start <= 1 && ms[i].line + 1 < lines.size &&
                ms.none { it.line == ms[i].line + 1 } && lines[ms[i].line + 1].length <= 24
            ) {
                // Or the label sits under the value ("1.2 km" / "Pickup distance").
                role = roleOf(lines[ms[i].line + 1])
            }
            for (k in i..j) ms[k].role = role ?: Role.UNKNOWN
            i = j + 1
        }
    }

    private fun List<Measure>.firstDistance(role: Role) = firstOrNull { it.kind == Kind.DISTANCE && it.role == role }?.value
    private fun List<Measure>.firstTime(role: Role) = firstOrNull { it.kind == Kind.TIME && it.role == role }?.value

    /* ---------------------------- locations ---------------------------- */

    private val PICKUP_LABEL = Regex("(?i)^(pick\\s?-?up(?:\\s(?:location|address|point))?|origin|from\\s*:)\\s*[:\\-–]?\\s*(.*)$")
    private val DROP_LABEL = Regex("(?i)^(drop(?:\\s?-?off)?(?:\\s(?:location|address|point))?|destination|dest\\.?|to\\s*:)\\s*[:\\-–]?\\s*(.*)$")
    private val NOT_PLACE = Regex(
        "(?i)^(away|km|kms|min|mins|distance|fare|accept|decline|reject|ignore|skip|ride|trip|bike|auto|cab|mini|prime|sedan|suv|moto|₹.*|\\d.*)$",
    )
    private val STRIP_MEASURE = Regex("(?i)\\s*\\(?\\d+(?:\\.\\d+)?\\s*(?:km|kms|m|mi|min|mins|hrs?)\\b\\)?(\\s*away)?")

    private fun placeOf(raw: String): String? {
        var s = STRIP_MEASURE.replace(raw, " ").replace(Regex("₹\\d+(\\.\\d+)?"), " ").trim(' ', '-', '–', ':', ',', '.', '(', ')')
        s = s.replace(Regex("\\s+"), " ")
        if (s.length < 3 || s.length > 140) return null
        if (!s.any { it.isLetter() }) return null
        if (NOT_PLACE.matches(s)) return null
        if (ACCEPT_LINE.matches(s) || DECLINE_LINE.matches(s)) return null
        return s
    }

    fun extractLocations(lines: List<String>): Pair<String?, String?> {
        var pickup: String? = null
        var drop: String? = null
        for (i in lines.indices) {
            val line = lines[i]
            val pm = if (pickup == null) PICKUP_LABEL.find(line) else null
            val dm = if (drop == null) DROP_LABEL.find(line) else null
            if (pm != null) pickup = placeOf(pm.groupValues[2]) ?: nextPlace(lines, i)
            if (dm != null) drop = placeOf(dm.groupValues[2]) ?: nextPlace(lines, i)
        }
        return pickup to drop
    }

    private fun nextPlace(lines: List<String>, from: Int): String? {
        for (k in from + 1..minOf(from + 2, lines.size - 1)) {
            if (PICKUP_LABEL.containsMatchIn(lines[k]) || DROP_LABEL.containsMatchIn(lines[k])) return null
            placeOf(lines[k])?.let { return it }
        }
        return null
    }

    /* ---------------------------- ride type ---------------------------- */

    private val RIDE_TYPES = listOf(
        "uberxl" to "UberXL", "uber xl" to "UberXL", "uberx" to "UberX", "uber go" to "Uber Go", "uber moto" to "Moto",
        "uber auto" to "Auto", "premier" to "Premier", "comfort" to "Comfort", "moto" to "Moto",
        "bike lite" to "Bike Lite", "bike" to "Bike", "auto" to "Auto", "cab economy" to "Cab Economy", "cab premium" to "Cab Premium",
        "prime sedan" to "Prime Sedan", "prime suv" to "Prime SUV", "prime play" to "Prime Play", "mini" to "Mini", "sedan" to "Sedan",
        "suv" to "SUV", "parcel" to "Parcel", "delivery" to "Delivery", "rental" to "Rental", "outstation" to "Outstation",
        "shared" to "Shared", "pool" to "Pool", "cab" to "Cab",
    )

    fun extractRideType(text: String): String? {
        val low = text.lowercase(Locale.ROOT)
        var best: Pair<Int, String>? = null
        for ((needle, label) in RIDE_TYPES) {
            val idx = Regex("(?<![a-z])${Regex.escape(needle)}(?![a-z])").find(low)?.range?.first ?: continue
            if (best == null || idx < best.first) best = idx to label
        }
        return best?.second
    }
}
