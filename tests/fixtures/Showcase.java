/*
 * Highlighting showcase: one file exercising every *final* Java language
 * feature through Java 27 (Java 26/27 added no final syntax; the newest final
 * syntax is from Java 25). Preview/incubator features are deliberately absent.
 */
package com.example.showcase;

import java.io.*;
import java.util.List;
import java.util.function.*;
import static java.lang.Math.max;
import static java.util.Objects.*;

/**
 * Javadoc comment with {@link String} and {@code inline code}.
 *
 * @param <T> a type parameter
 * @author someone
 */
@SuppressWarnings({"unchecked", "rawtypes"})
@FunctionalInterface
@interface Marker {
    String value() default "";
    int[] codes() default {1, 2};
}

// --- Java 17: sealed hierarchies -------------------------------------------
sealed interface Shape permits Circle, Square, Rect {}

record Circle(double radius) implements Shape {}

final class Square implements Shape {
    private final double side;
    Square(double side) { this.side = side; }
}

non-sealed class Rect implements Shape {}

// --- Java 16: records (compact canonical constructor, statics) ---------------
record Point(int x, int y) {
    static final Point ORIGIN = new Point(0, 0);

    Point {
        if (x < 0 || y < 0) {
            throw new IllegalArgumentException("negative: %d,%d".formatted(x, y));
        }
    }

    Point withX(int nx) { return new Point(nx, y); }
}

record Pair<A, B>(A first, B second) {}

// --- Enums ---------------------------------------------------------------------
enum Planet implements Supplier<String> {
    MERCURY(3.303e+23, 2.4397e6),
    EARTH(5.976e+24, 6.37814e6) {
        @Override public String get() { return "home"; }
    };

    private final double mass, radius;

    Planet(double mass, double radius) {
        this.mass = mass;
        this.radius = radius;
    }

    @Override
    public String get() { return name().toLowerCase(); }
}

public class Showcase<T extends Comparable<? super T>> extends Base implements Runnable, Serializable {

    // --- Literals ------------------------------------------------------------
    private static final long BIG = 1_000_000L;
    private static final int BIN = 0b1010_1010, OCT = 0755, HEX = 0xCAFE_BABE;
    private static final float F = 1.5f, F2 = .5F, F3 = 1e10f;
    private static final double D = 3.14d, HEX_FLOAT = 0x1.8p3, EXP = 6.022e23;
    private static final char C = 'a', TAB = '\t', UNI = '\u0041', QUOTE = '\'', OCTAL = '\7';
    private static final boolean YES = true, NO = false;
    private static final Object NOTHING = null;
    private static final String S = "tab\t newline\n quote\" backslash\\ unicode\u00e9";

    // --- Java 15: text blocks --------------------------------------------------
    private static final String JSON = """
            {
              "name": "zed",   \s
              "quote": "\"",
              "joined": "one \
            two"
            }
            """;

    // --- Fields with type annotations, arrays, generics, transient/volatile ----
    private transient volatile int counter;
    protected @Deprecated List<@SuppressWarnings("x") String> names;
    int[][] matrix = new int[3][];
    T[] items;

    // --- Java 25: flexible constructor bodies (JEP 513) -------------------------
    public Showcase(int size) {
        if (size < 0) throw new IllegalArgumentException("size");
        var checked = Math.abs(size);
        super(checked);
        counter = size;
    }

    public Showcase() {
        int defaults = 16;
        this(defaults);
    }

    Showcase(Outer outer, int n) {
        requireNonNull(outer);
        outer.super(n);
    }

    // --- Generic methods, varargs, throws, synchronized, labels ----------------
    @SafeVarargs
    public static synchronized <E extends Number & Comparable<E>> E maxOf(final E... values)
            throws IOException, InterruptedException {
        E best = null;
        outer:
        for (int i = 0; i < values.length; i++) {
            for (E v : values) {
                if (v == null) continue outer;
                if (best == null || v.compareTo(best) > 0) best = v;
                if (i > 100) break outer;
            }
        }
        assert best != null : "no values";
        return best;
    }

    // --- Java 21/22: patterns, switch, unnamed variables -------------------------
    static String describe(Object obj) {
        if (obj instanceof final String s && !s.isEmpty()) {
            return "string " + s;
        }
        if (obj instanceof Point(int x, _)) {
            return "x=" + x;
        }
        return switch (obj) {
            case null -> "null";
            case Integer i when i > 0 -> "positive " + i;
            case Integer _ -> "integer";
            case Long _, Short _ -> "long or short";
            case Circle(var r) -> "circle " + r;
            case Pair(Point(var x, var y), _) -> "pair at " + x + "," + y;
            case Planet p when p == Planet.EARTH -> "earth";
            case int[] arr -> "ints " + arr.length;
            default -> obj.toString();
        };
    }

    static int classic(Shape shape, Planet planet, String text) {
        int result = switch (planet) {
            case MERCURY, EARTH -> 1;
        };
        switch (text) {
            case "a", "b":
                result++;
                break;
            case null, default:
                result--;
        }
        return switch (shape) {
            case Circle c -> {
                double area = Math.PI * c.radius() * c.radius();
                yield (int) area;
            }
            case Square _ -> 4;
            case Rect _ -> 2;
        };
    }

    static void unnamed(List<String> list) throws Exception {
        int total = 0;
        for (var _ : list) total++;
        for (String _ : list) total--;
        var _ = list.size();
        try (var _ = new StringReader("x")) {
            total += 1;
        } catch (IllegalStateException | IllegalArgumentException _) {
            total = -1;
        } finally {
            total = 0;
        }
        BiFunction<Integer, Integer, Integer> second = (_, b) -> b;
        Consumer<String> ignore = _ -> {};
    }

    // --- Lambdas, method references, var, anonymous classes, operators -----------
    @Override
    public void run() {
        var list = List.of(3, 1, 2);
        Function<Integer, Integer> square = x -> x * x;
        BinaryOperator<Integer> add = (var a, var b) -> a + b;
        Supplier<Showcase<String>> ctor = Showcase::new;
        Function<String, Integer> len = String::length;
        IntFunction<int[]> arr = int[]::new;
        Runnable r = new Runnable() {
            @Override public void run() { System.out.println(this); }
        };
        List<? extends Number> wildcard = new java.util.ArrayList<>();
        int a = 5, b = 3;
        a += b; a -= b; a *= b; a /= b; a %= b;
        a &= b; a |= b; a ^= b; a <<= 1; a >>= 1; a >>>= 1;
        boolean logic = (a > b) && (a < b) || !(a == b) ^ (a != b);
        int bits = ~a & b | a ^ b << 2 >> 1 >>> 3;
        int ternary = a >= b ? a : b <= a ? b : 0;
        a++; --b;
        Object o = (Object) list;
        long cast = (long) a;
        char[] chars = {'x', 'y'};
        System.out.println(Showcase.super.hashCode());
        this.counter = Showcase.class.hashCode();
    }

    // --- Nested/local/static types, interfaces with default & private methods ----
    interface Greeter {
        String name();
        default String greet() { return prefix() + name(); }
        private String prefix() { return "Hello, "; }
        static Greeter of(String n) { return () -> n; }
    }

    static class Nested<K, V> {
        native void nativeMethod();
        strictfp double precise() { return 0.1 + 0.2; }
    }

    abstract static class Abstract {
        protected abstract void doIt();
    }

    void localTypes() {
        record LocalRecord(String id) {}
        enum LocalEnum { A, B }
        interface LocalInterface {}
        class LocalClass {}
        do {
            counter--;
        } while (counter > 0);
        while (true) {
            if (counter++ > 10) break;
        }
        synchronized (this) {
            counter = 0;
        }
        throw new UnsupportedOperationException();
    }

    // Contextual keywords used as identifiers are still legal:
    void identifiers() {
        int record = 1, sealed = 2, permits = 3, yield = 4, when = 5, module = 6, open = 7, with = 8;
        var var = record + sealed + permits + when + module + open + with;
    }
}
