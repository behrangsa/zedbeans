// Java 25: compact source file (JEP 512) with a module import (JEP 511)
// and an instance main method. No enclosing class declaration.
import module java.base;
import module java.net.http;
import module.legacy.Helper; // a *package* named `module` is still an ordinary import

final String GREETING = "Hello";
private static int calls = 0;

record Greeting(String to) {}

String greet(String name) {
    calls++;
    return GREETING + ", " + name + "!";
}

void main() {
    List<String> names = List.of("Zed", "Duke");
    for (var name : names) {
        IO.println(greet(name));
    }
    var g = new Greeting("world");
    IO.println(g + " after " + calls + " calls");
}
