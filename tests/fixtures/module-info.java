/**
 * Module declaration exercising every module directive (Java 9+).
 */
@Deprecated(since = "1")
open module com.example.app {
    requires java.base;
    requires transitive java.logging;
    requires static java.compiler;
    requires static transitive java.desktop;

    exports com.example.api;
    exports com.example.internal to com.example.test, com.example.tools;

    opens com.example.model;
    opens com.example.secret to java.xml.bind;

    uses com.example.spi.Plugin;
    provides com.example.spi.Plugin with com.example.impl.FastPlugin, com.example.impl.SafePlugin;
}
